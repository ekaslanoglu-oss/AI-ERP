// Ortak biçim yardımcıları (core/format.js).
import { trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı ve kısayollar.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId } from '../../core/validation.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Girdi şemaları ve biçimleyiciler.
import { quoteListQuery,quoteCreateInput,quoteCopyInput,quoteUpdateInput,quoteActionInput,revisionValue,formatQuoteNumber,displayQuoteNumber,paymentTermsText } from './quotes.schemas.js';
// Yanıt biçimleri.
import { presentQuote,presentQuoteSummary,presentRevision,presentDocument,presentCommandResult } from './quotes.presenter.js';
// Maliyet izni (contract.json ve migration 20261105000100 ile aynı).
export const COSTING_PERMISSION='sales.quotes.costing';
// Tekillik ihlali → kod.
const QUOTE_CONFLICTS=Object.freeze({quotes_number_unique:'DUPLICATE_VALUE',quote_revisions_quote_revision_unique:'VERSION_CONFLICT'});
// Kalem karşılaştırmasında kullanılan alanlar.
const LINE_FIELDS=['line_no','part_no','description','drawing_revision','material_grade','material_size','quantity','unit_price','price_source','margin_percent'];
const DECIMAL_FIELDS=new Set(['quantity','unit_price','margin_percent','vat_rate']);
const sameValue=(field,a,b)=>DECIMAL_FIELDS.has(field)?trimDecimal(a??null)===trimDecimal(b??null):(a??null)===(b??null);
// Maliyet satırı listelerinin eşitliği.
const sameComponents=(a,b)=>JSON.stringify(a.map(item=>[item.kind,item.description??null,item.basis,trimDecimal(item.quantity),trimDecimal(item.unit_cost)]))
 ===JSON.stringify(b.map(item=>[item.kind,item.description??null,item.basis,trimDecimal(item.quantity),trimDecimal(item.unit_cost)]));
// Taraf adresinden tek satırlık müşteri adresi: fatura adresi, yoksa ilk adres.
export function partyAddress(party) {
 const addresses=party?.addresses??[];
 const address=addresses.find(item=>item.kind==='billing')??addresses[0];
 return address?`${address.address} ${address.city}${address.country_code&&address.country_code!=='TR'?' / '+address.country_code:''}`:null;
}
// Yeni teklifte önerilen teslimat yeri: müşterinin Sevk adresi, yoksa Fatura adresi; alan sınırını (200) aşarsa boş kalır.
function defaultDeliveryPlace(party) {
 const addresses=party?.addresses??[];
 const address=addresses.find(item=>item.kind==='shipping')??addresses.find(item=>item.kind==='billing');
 const text=address?`${address.address}, ${address.city}${address.country_code&&address.country_code!=='TR'?', '+address.country_code:''}`:null;
 return text&&[...text].length<=200?text:null;
}
// Teklif servisi. parties: accounting taraf okuyucusu; companyProfile: settings firma profili okuyucusu.
export function createQuotesService(repository,{customers,parties,companyProfile,materialPrices=null,mailDeliveryGuard=null}) {
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 const canCost=actor=>Array.isArray(actor?.permissions) && actor.permissions.includes(COSTING_PERMISSION);
 // Kalemleri tam liste olarak eşitler. Maliyet izni yoksa maliyet alanları korunur; hesaplanan fiyat yalnız mevcut hesaplanan kalemde sürer.
 async function syncLines(transaction,context,quoteId,input) {
  const costing=canCost(context.actor);
  if(!costing && input.some(line=>line.hasCosting)) throw new HttpError(403,'COSTING_FORBIDDEN');
  const current=await repository.lockLines(quoteId,transaction), byId=new Map(current.map(line=>[line.id,line]));
  if(input.some(line=>line.id && !byId.has(line.id))) throw new HttpError(422,'UNKNOWN_LINE');
  const kept=new Set(input.filter(line=>line.id).map(line=>line.id)), summary={added:[],updated:[],removed:[],costing_changed:false};
  for(const line of current.filter(row=>!kept.has(row.id))) {await repository.deleteLine(line.id,transaction);summary.removed.push(line.line_no);}
  for(const [index,item] of input.entries()) {
   const before=item.id?byId.get(item.id):null, lineNo=index+1;
   // Gönderilmeyen maliyet alanı mevcut değeriyle kalır.
   let priceSource=item.price_source, margin=item.margin_percent!==undefined?item.margin_percent:(before?.margin_percent??null),
    components=item.cost_components!==undefined?item.cost_components:(before?.cost_components??[]);
   if(!costing) {
    // İzinsiz kullanıcı: kâr oranı ve maliyet satırları dokunulmadan kalır; hesaplanan fiyat yalnız zaten hesaplanan kalemde sürer.
    if(priceSource==='calculated' && before?.price_source!=='calculated') throw new HttpError(403,'COSTING_FORBIDDEN');
    margin=before?before.margin_percent:null; components=before?before.cost_components:[];
   } else if(priceSource==='calculated' && (margin===null || !components.length)) throw new HttpError(422,'COSTING_INCOMPLETE');
   const values={line_no:lineNo,part_no:item.part_no,description:item.description,drawing_revision:item.drawing_revision,
    material_grade:item.material_grade??null,material_size:item.material_size??null,quantity:item.quantity,
    price_source:priceSource,margin_percent:margin,unit_price:priceSource==='manual'?item.unit_price:(before?.unit_price??'0')};
   if(!before) {
    const id=await repository.insertLine(quoteId,values,context.actor.id,transaction);
    if(costing && components.length) {await repository.replaceComponents(id,components,context.actor.id,transaction);summary.costing_changed=true;}
    summary.added.push(lineNo); continue;
   }
   const fieldsChanged=LINE_FIELDS.some(field=>!sameValue(field,values[field],before[field]));
   const componentsChanged=costing && item.cost_components!==undefined && !sameComponents(components,before.cost_components);
   if(fieldsChanged) await repository.updateLine({...values,id:before.id},context.actor.id,transaction);
   if(componentsChanged) {await repository.replaceComponents(before.id,components,context.actor.id,transaction);summary.costing_changed=true;}
   if(fieldsChanged || componentsChanged) summary.updated.push(lineNo);
  }
  if(await repository.recalculate(quoteId,transaction)) throw new HttpError(422,'COSTING_INCOMPLETE');
  return summary;
 }
 // Çıktı belgesi: gönderimde dondurulur, taslakta ön izleme olarak üretilir (tek kaynak).
 async function buildDocument(transaction,quote,{actor,date}) {
  const lines=await repository.getLines(quote.id,transaction);
  const customer=await customers.get(quote.customer_id,transaction), party=await parties.get(transaction,customer.party_id);
  const {profile,bankAccounts}=await companyProfile.get(transaction);
  const bank=bankAccounts.find(item=>item.currency===quote.currency)??null;
  return {
   number:quote.number,display_number:displayQuoteNumber(quote.number,quote.revision,lines.length),revision:quote.revision,
   quote_date:date.quoteDate,valid_until:date.validUntil,validity_days:quote.validity_days,currency:quote.currency,vat_rate:quote.vat_rate,
   lead_time_value:quote.lead_time_value,lead_time_unit:quote.lead_time_unit,delivery_place:quote.delivery_place,freight_by:quote.freight_by,
   payment_terms:quote.payment_terms,customer_rfq_no:quote.customer_rfq_no,notes:quote.notes,
   form:profile?{code:profile.form_code??null,published_on:profile.form_published_on??null,revision:profile.form_revision??null}:null,
   supplier:profile?{legal_name:profile.legal_name,short_name:profile.short_name,address:profile.address,tax_office:profile.tax_office??null,tax_id:profile.tax_id??null,
    email:profile.email??null,phone:profile.phone??null,contact_name:actor.full_name??null,
    bank:bank?{bank_name:bank.bank_name,branch:bank.branch??null,iban:bank.iban}:null}:null,
   customer:{code:customer.code,legal_name:party.legal_name,address:partyAddress(party),tax_office:party.tax_office??null,tax_id:party.tax_id??null,
    contact_name:quote.contact_name,contact_email:quote.contact_email},
   lines:lines.map(line=>({line_no:line.line_no,part_no:line.part_no,description:line.description,drawing_revision:line.drawing_revision,
    material_grade:line.material_grade??null,material_size:line.material_size??null,quantity:line.quantity,
    unit_price:line.unit_price,line_total:line.line_total})),
   line_count:lines.length,totals:{subtotal:quote.subtotal,vat_amount:quote.vat_amount,total:quote.total},
   costing:lines.map(line=>({line_no:line.line_no,price_source:line.price_source,margin_percent:line.margin_percent,unit_cost:line.unit_cost,
    suggested_unit_price:line.suggested_unit_price,cost_components:line.cost_components})),
  };
 }
 // Ayrıntı: başlık + kalemler (maliyet izni yoksa maliyet alanları çıkarılır).
 async function detail(transaction,id,actor) {
  const quote=found(await repository.getQuote(id,transaction));
  return presentQuote(quote,await repository.getLines(id,transaction),{costing:canCost(actor),orders:await repository.listOrders(id,transaction)});
 }
 // Durum geçişi ortak gövdesi: kilitle, sürüm ve durum denetle, geçişi yaz, audit.
 async function changeStatus(context,id,body,{name,from,to,inputOptions={},check,fields,action,audited}) {
  const targetId=recordId(id), input=quoteActionInput(body,inputOptions);
  return runCommand(repository.transaction,context,{name,parts:{id:targetId,body:input},conflicts:QUOTE_CONFLICTS},async transaction=>{
   const quote=found(await repository.getQuote(targetId,transaction,{lock:true}));
   if(quote.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
   if(!from.includes(quote.status)) throw new HttpError(409,'INVALID_QUOTE_STATUS');
   // Dış gönderim ile revizyon/iptal çakışmasın; belirsiz sonuç manuel mutabakatla çözülür.
   if(mailDeliveryGuard && ['draft','cancelled'].includes(to) && quote.status!=='draft' && await mailDeliveryGuard(targetId,quote.revision,transaction)) throw new HttpError(409,'QUOTE_MAIL_UNRESOLVED');
   if(check) await check(transaction,quote,input);
   const row=await repository.transition(targetId,input.version,from,{status:to,...fields(input)},context.actor.id,transaction);
   if(!row) throw new HttpError(409,'VERSION_CONFLICT');
   const after=await repository.getQuote(targetId,transaction);
   await audit(transaction,context,{action,entityType:'sales.quotes',entityId:targetId,reason:input.reason??null,
    before:{status:quote.status,revision:quote.revision},after:{status:to,revision:after.revision,...(audited?audited(input,after):{})}});
   return {status:200,body:presentCommandResult(after)};
  });
 }
 // Yeni taslak: numara müşteri kodu + müşteri başına yıl boyu sıfırlanmayan sıra, ABC-001 (K-074; oluşturma ve kopyalama ortak).
 async function insertDraft(transaction,context,customer,header) {
  const {year}=await repository.today(transaction), prefix=customer.code.slice(0,3);
  const sequence=Number(await nextNumber(transaction,{kind:'sales.quote:'+prefix,actorId:context.actor.id}));
  const number=formatQuoteNumber(prefix,sequence);
  const id=await repository.insertQuote({...header,customerId:customer.id,number,year,sequence,actorId:context.actor.id},transaction);
  return {id,number};
 }
 return {
  // Sayfalı liste (tutarlar dahil; maliyet yok).
  async listQuotes(query) {
   const filter=quoteListQuery(query);
   const page=await repository.transaction(t=>repository.listQuotes(filter,t));
   return {items:page.items.map(presentQuoteSummary),total:page.total,limit:filter.limit,offset:filter.offset};
  },
  // Ayrıntı.
  async getQuote(context,id) {
   const value=recordId(id); return {item:await repository.transaction(t=>detail(t,value,context.actor))};
  },
  // Gönderilmiş sürümler.
  async listRevisions(id) {
   const value=recordId(id);
   return repository.transaction(async t=>{found(await repository.getQuote(value,t));return {items:(await repository.listRevisions(value,t)).map(row=>presentRevision(row))};});
  },
  // Tek gönderilmiş sürüm ve belgesi.
  async getRevision(context,id,revision) {
   const value=recordId(id), number=revisionValue(revision);
   return repository.transaction(async t=>{
    found(await repository.getQuote(value,t));
    return {item:presentRevision(found(await repository.getRevision(value,number,t)),{costing:canCost(context.actor)})};
   });
  },
  // Çıktı belgesi: taslakta canlı ön izleme ("TASLAK"), diğer durumlarda son gönderilen sürüm.
  // Fiyat oluşturmada seçilen malzemeler (K-098): yalnız etkin kayıtlar; kg fiyatı TL. sales.quotes.costing ister.
  async listMaterialPrices() {
   const rows=await repository.transaction(t=>materialPrices.list(t,{activeOnly:true}));
   return {items:rows.map(row=>({id:row.id,name:row.name,standard:row.standard??null,density:row.density,kg_price:row.kg_price,currency:'TRY'}))};
  },
  async getDocument(context,id) {
   const value=recordId(id);
   return repository.transaction(async t=>{
    const quote=found(await repository.getQuote(value,t));
    // Taslak değilse son gönderilen sürüm (hiç gönderilmeden iptal edilen teklifte sürüm yoktur, ön izleme döner).
    if(quote.status!=='draft') {
     const revision=await repository.getRevision(value,null,t);
     if(revision) return {item:{draft:false,revision:revision.revision,sent_at:revision.sent_at,document:presentDocument(revision.snapshot,{costing:canCost(context.actor)})}};
    }
    const today=await repository.today(t,quote.validity_days);
    const document=await buildDocument(t,quote,{actor:context.actor,date:{quoteDate:today.date,validUntil:today.valid_until}});
    return {item:{draft:true,revision:quote.revision,sent_at:null,document:presentDocument(document,{costing:canCost(context.actor)})}};
   });
  },
  // Taslak oluşturur: numara müşteri ön eki + yıl + ön ek başına sıra; varsayılanlar müşteri ve firma profilinden.
  async createQuote(context,body) {
   const input=quoteCreateInput(body);
   return runCommand(repository.transaction,context,{name:'sales.quotes.create',parts:{body:input},conflicts:QUOTE_CONFLICTS},async transaction=>{
    const customer=await customers.get(input.customerId,transaction);
    if(!customer) throw new HttpError(422,'UNKNOWN_CUSTOMER');
    if(!customer.party_active) throw new HttpError(422,'CUSTOMER_INACTIVE');
    const {profile}=await companyProfile.get(transaction);
    // Müşteri kaydındaki bilgiler önerilir: ilk yetkili (ad, e-posta) ve Sevk (yoksa Fatura) adresi; taslakta değiştirilebilir.
    const party=await parties.get(transaction,customer.party_id), contact=party?.contacts?.[0]??null;
    const header={currency:'TRY',vat_rate:'20',validity_days:3,lead_time_value:null,lead_time_unit:null,delivery_place:defaultDeliveryPlace(party),freight_by:null,
     payment_terms:paymentTermsText(customer.payment_term_days),customer_rfq_no:null,contact_name:contact?.name??null,contact_email:contact?.email??null,
     notes:profile?.default_quote_notes??null,...input.header};
    const {id,number}=await insertDraft(transaction,context,{...customer,id:input.customerId},header);
    const lines=await syncLines(transaction,context,id,input.lines);
    await audit(transaction,context,{action:'sales.quote.created',entityType:'sales.quotes',entityId:id,
     after:{number,customer_id:input.customerId,currency:header.currency,status:'draft',revision:0,lines_added:lines.added}});
    return {status:201,body:presentCommandResult(await repository.getQuote(id,transaction))};
   });
  },
  // Kopyala: aynı müşteriye yeni taslak (yeni numara, R0); şartlar, notlar ve kalemler gelir, müşteri talep no gelmez.
  // Maliyet satırları yalnız maliyet izniyle kopyalanır; izin yoksa kalem o anki birim fiyatıyla elle fiyatlı gelir.
  async copyQuote(context,id,body) {
   const targetId=recordId(id);
   quoteCopyInput(body);
   return runCommand(repository.transaction,context,{name:'sales.quotes.copy',parts:{id:targetId},conflicts:QUOTE_CONFLICTS},async transaction=>{
    const source=found(await repository.getQuote(targetId,transaction));
    const customer=await customers.get(source.customer_id,transaction);
    if(!customer.party_active) throw new HttpError(422,'CUSTOMER_INACTIVE');
    const header=Object.fromEntries(['currency','vat_rate','validity_days','lead_time_value','lead_time_unit','delivery_place','freight_by','payment_terms',
     'contact_name','contact_email','notes'].map(key=>[key,source[key]??null]));
    const {id:newId,number}=await insertDraft(transaction,context,{...customer,id:source.customer_id},{...header,customer_rfq_no:null});
    const costing=canCost(context.actor);
    const lines=(await repository.getLines(targetId,transaction)).map(line=>({id:null,part_no:line.part_no,description:line.description,drawing_revision:line.drawing_revision,
     material_grade:line.material_grade??null,material_size:line.material_size??null,
     quantity:line.quantity,hasCosting:costing,
     ...(costing?{price_source:line.price_source,margin_percent:line.margin_percent,unit_price:line.price_source==='manual'?line.unit_price:null,
      cost_components:line.cost_components.map(({kind,description,basis,quantity,unit_cost})=>({kind,description,basis,quantity,unit_cost}))}
      :{price_source:'manual',unit_price:line.unit_price,margin_percent:undefined,cost_components:undefined})}));
    const summary=await syncLines(transaction,context,newId,lines);
    await audit(transaction,context,{action:'sales.quote.created',entityType:'sales.quotes',entityId:newId,
     after:{number,customer_id:source.customer_id,currency:header.currency,status:'draft',revision:0,copied_from:source.number,lines_added:summary.added,costing_copied:costing}});
    return {status:201,body:presentCommandResult(await repository.getQuote(newId,transaction))};
   });
  },
  // Taslağı günceller: tam başlık + kalemlerin tam listesi.
  async updateQuote(context,id,body) {
   const targetId=recordId(id), input=quoteUpdateInput(body);
   return runCommand(repository.transaction,context,{name:'sales.quotes.update',parts:{id:targetId,body:input},conflicts:QUOTE_CONFLICTS},async transaction=>{
    const quote=found(await repository.getQuote(targetId,transaction,{lock:true}));
    if(quote.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(quote.status!=='draft') throw new HttpError(409,'QUOTE_NOT_EDITABLE');
    const before={},after={};
    for(const [key,value] of Object.entries(input.header)) if(!sameValue(key,value,quote[key])){before[key]=quote[key]??null;after[key]=value;}
    const lines=await syncLines(transaction,context,targetId,input.lines);
    const linesChanged=lines.added.length+lines.updated.length+lines.removed.length>0;
    if(!Object.keys(after).length && !linesChanged) return {status:200,body:presentCommandResult(quote)};
    if(!await repository.updateHeader(targetId,input.version,{...quote,...input.header},context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'sales.quote.updated',entityType:'sales.quotes',entityId:targetId,before,
     after:{...after,lines_added:lines.added,lines_updated:lines.updated,lines_removed:lines.removed,costing_changed:lines.costing_changed}});
    return {status:200,body:presentCommandResult(await repository.getQuote(targetId,transaction))};
   });
  },
  // Gönder: tarih konur, belge dondurulur (quote_revisions), durum 'sent'.
  async sendQuote(context,id,body) {
   const targetId=recordId(id), input=quoteActionInput(body);
   return runCommand(repository.transaction,context,{name:'sales.quotes.send',parts:{id:targetId,body:input},conflicts:QUOTE_CONFLICTS},async transaction=>{
    const quote=found(await repository.getQuote(targetId,transaction,{lock:true}));
    if(quote.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(quote.status!=='draft') throw new HttpError(409,'INVALID_QUOTE_STATUS');
    if(!quote.customer_active) throw new HttpError(422,'CUSTOMER_INACTIVE');
    const lines=await repository.getLines(targetId,transaction);
    if(!lines.length) throw new HttpError(422,'QUOTE_HAS_NO_LINES');
    if(lines.some(line=>!/[1-9]/.test(line.unit_price))) throw new HttpError(422,'LINE_PRICE_REQUIRED');
    const {profile,bankAccounts}=await companyProfile.get(transaction);
    if(!profile) throw new HttpError(422,'COMPANY_PROFILE_REQUIRED');
    if(!bankAccounts.some(item=>item.currency===quote.currency)) throw new HttpError(422,'BANK_ACCOUNT_REQUIRED');
    if(!await repository.transition(targetId,input.version,['draft'],{status:'sent',stampDate:true},context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    const sent=await repository.getQuote(targetId,transaction);
    const document=await buildDocument(transaction,sent,{actor:context.actor,date:{quoteDate:sent.quote_date,validUntil:sent.valid_until}});
    await repository.insertRevision({quoteId:targetId,revision:sent.revision,currency:sent.currency,subtotal:sent.subtotal,vatAmount:sent.vat_amount,total:sent.total,
     snapshot:document,actorId:context.actor.id},transaction);
    await audit(transaction,context,{action:'sales.quote.sent',entityType:'sales.quotes',entityId:targetId,before:{status:'draft'},
     after:{status:'sent',revision:sent.revision,quote_date:sent.quote_date,valid_until:sent.valid_until,currency:sent.currency,total:sent.total,line_count:lines.length}});
    return {status:200,body:presentCommandResult(sent)};
   });
  },
  // Revize: gönderilmiş/reddedilmiş teklif taslağa döner, revizyon artar; dondurulmuş sürüm kalır.
  reviseQuote:(context,id,body)=>changeStatus(context,id,body,{name:'sales.quotes.revise',from:['sent','rejected'],to:'draft',action:'sales.quote.revised',
   fields:()=>({revisionIncrement:true,clearDate:true,clearDecision:true})}),
  // Kabul: yalnız gönderilmiş ve süresi dolmamış teklif; müşteri referansı isteğe bağlı.
  acceptQuote:(context,id,body)=>changeStatus(context,id,body,{name:'sales.quotes.accept',from:['sent'],to:'accepted',action:'sales.quote.accepted',
   inputOptions:{reference:true},check:async(_t,quote)=>{if(quote.expired) throw new HttpError(422,'QUOTE_EXPIRED');},
   fields:input=>({decide:true,reference:input.reference,reason:input.note}),audited:input=>({reference:input.reference,note:input.note})}),
  // Ret: gerekçe zorunlu.
  rejectQuote:(context,id,body)=>changeStatus(context,id,body,{name:'sales.quotes.reject',from:['sent'],to:'rejected',action:'sales.quote.rejected',
   inputOptions:{reason:true},fields:input=>({decide:true,reason:input.reason})}),
  // İptal: taslak veya gönderilmiş; gerekçe zorunlu. Numara boşa düşer ama kayıt kalır.
  cancelQuote:(context,id,body)=>changeStatus(context,id,body,{name:'sales.quotes.cancel',from:['draft','sent'],to:'cancelled',action:'sales.quote.cancelled',
   inputOptions:{reason:true},fields:input=>({decide:true,reason:input.reason})}),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / teklif servisi (Adım 08, K-031).
 * Durum akışı: taslak → gönderildi → kabul/ret; gönderilmiş veya reddedilmiş teklif revize edilip taslağa döner (R+1);
 * taslak/gönderilmiş iptal edilebilir. Yalnız taslak düzenlenir. Gönderimde tarih (İstanbul günü) konur ve çıktı belgesi
 * sales.quote_revisions'a değiştirilemez olarak yazılır; belge firma profili, banka hesabı, müşteri adresi ve kalemleri
 * o anki hâliyle kopyalar. Taslak ön izlemesi aynı buildDocument ile üretilir.
 * Maliyet ("sales.quotes.costing") izni yoksa maliyet alanları gösterilmez, gönderilemez ve mevcutları korunur.
 * Her komut Idempotency-Key, iyimser kilit ve audit'lidir; yanıt kısadır (idempotency 64 KB sınırı), ayrıntı GET ile okunur.
 */
