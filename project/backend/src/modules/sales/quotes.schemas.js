// Ortak girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,onlyQuery,paging,searchText } from '../../core/validation.js';
// Sabit listeler.
export const QUOTE_STATUSES=Object.freeze(['draft','sent','accepted','rejected','cancelled']);
export const CURRENCIES=Object.freeze(['TRY','USD','EUR']);
export const LEAD_TIME_UNITS=Object.freeze(['business_day','calendar_day','week']);
export const FREIGHT=Object.freeze(['supplier','customer']);
export const PRICE_SOURCES=Object.freeze(['manual','calculated']);
export const COST_KINDS=Object.freeze(['setup','machining','material','external_process','tooling','overhead','other']);
// percent: yalnız genel giderde; doğrudan birim maliyetin yüzdesi (quantity = yüzde, unit_cost = 0).
export const COST_BASES=Object.freeze(['per_piece','per_lot','percent']);
// Sınırlar (plan gözden geçirmesi 7).
export const MAX_LINES=100, MAX_COMPONENTS=20;
// BIGINT kimlik metni.
const ID=/^[1-9][0-9]{0,17}$/;
const EMAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Ondalık değer: yalnız string, nokta ayraçlı, en çok 14 tam hane; float kabul edilmez (yuvarlama hatası olmasın).
export function decimalValue(value,{scale,positive=false,max=null},code) {
 if(typeof value!=='string') throw bad(code);
 const text=value.trim();
 if(!new RegExp(`^[0-9]{1,14}(\\.[0-9]{1,${scale}})?$`).test(text)) throw bad(code);
 const [whole,fraction='']=text.split('.');
 const normalized=String(BigInt(whole))+(fraction?'.'+fraction:'');
 if(positive && !/[1-9]/.test(normalized)) throw bad(code);
 if(max!==null && Number(normalized)>max) throw bad(code);
 return normalized;
}
// Tam sayı aralığı.
function integerValue(value,min,max,code) {
 if(!Number.isInteger(value) || value<min || value>max) throw bad(code);
 return value;
}
// Seçim listesi.
const choice=(value,list,code)=>{if(!list.includes(value)) throw bad(code);return value;};
// İsteğe bağlı seçim (null/boş = yok).
const optionalChoice=(value,list,code)=>value===undefined||value===null||value===''?null:choice(value,list,code);
// Liste süzgeci.
export function quoteListQuery(query={}) {
 onlyQuery(query,['q','customer_id','status','year','limit','offset']);
 if(query.status!==undefined && !QUOTE_STATUSES.includes(query.status)) throw bad('INVALID_FILTER');
 if(query.year!==undefined && (!/^[0-9]{4}$/.test(query.year) || Number(query.year)<2000)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),customerId:query.customer_id===undefined?null:bodyId(query.customer_id,'INVALID_FILTER'),status:query.status??null,
  year:query.year===undefined?null:Number(query.year),...paging(query)};
}
// Maliyet satırı (kimliksiz; kalemin satırları her güncellemede bütünüyle yeniden yazılır).
function componentValue(item) {
 plainBody(item,['kind','description','basis','quantity','unit_cost']);
 const kind=choice(item.kind,COST_KINDS,'INVALID_COST_COMPONENT');
 const description=optionalText(item.description,200,'INVALID_COST_COMPONENT');
 if(['external_process','other'].includes(kind) && !description) throw bad('INVALID_COST_COMPONENT');
 const basis=choice(item.basis,COST_BASES,'INVALID_COST_COMPONENT');
 if(basis==='percent') {
  // Genel gider yüzdesi: 0 < yüzde ≤ 1000, birim tutar yok (0).
  if(kind!=='overhead' || (item.unit_cost!==undefined && item.unit_cost!==null && item.unit_cost!=='' && decimal(item.unit_cost)!=='0')) throw bad('INVALID_COST_COMPONENT');
  return {kind,description,basis,quantity:decimalValue(item.quantity,{scale:4,positive:true,max:1000},'INVALID_COST_COMPONENT'),unit_cost:'0'};
 }
 return {kind,description,basis,quantity:decimalValue(item.quantity,{scale:4,positive:true},'INVALID_COST_COMPONENT'),unit_cost:decimalValue(item.unit_cost,{scale:4},'INVALID_COST_COMPONENT')};
}
// "0.000" → "0" (yüzde satırında birim tutar kontrolü için).
const decimal=value=>typeof value==='string'&&/^[0-9]+(\.[0-9]+)?$/.test(value.trim())?String(Number(value)):String(value);
// Teklif kalemi. Maliyet alanları (margin_percent, cost_components) yalnız "costing" izniyle kabul edilir (serviste denetlenir).
function lineValue(item) {
 plainBody(item,['id','part_no','description','drawing_revision','material_grade','material_size','quantity','unit_price','price_source','margin_percent','cost_components']);
 if(item.id!==undefined && (typeof item.id!=='string' || !ID.test(item.id))) throw bad('INVALID_LINE');
 const priceSource=item.price_source===undefined?'manual':choice(item.price_source,PRICE_SOURCES,'INVALID_PRICE_SOURCE');
 const line={id:item.id??null,part_no:requiredText(item.part_no,100,'INVALID_PART_NO'),description:optionalText(item.description,500,'INVALID_LINE_DESCRIPTION'),
  drawing_revision:optionalText(item.drawing_revision,30,'INVALID_DRAWING_REVISION'),
  material_grade:optionalText(item.material_grade,100,'INVALID_MATERIAL'),material_size:optionalText(item.material_size,100,'INVALID_MATERIAL'),quantity:decimalValue(item.quantity,{scale:4,positive:true},'INVALID_QUANTITY'),
  price_source:priceSource,hasCosting:item.margin_percent!==undefined||item.cost_components!==undefined,
  // undefined = alan gönderilmedi (mevcut değer korunur); null = boşalt.
  margin_percent:item.margin_percent===undefined?undefined:item.margin_percent===null||item.margin_percent===''?null:decimalValue(item.margin_percent,{scale:2,max:1000},'INVALID_MARGIN'),
  cost_components:undefined,unit_price:null};
 if(item.cost_components!==undefined) {
  if(!Array.isArray(item.cost_components) || item.cost_components.length>MAX_COMPONENTS) throw bad('INVALID_COST_COMPONENT');
  line.cost_components=item.cost_components.map(componentValue);
 }
 // Elle fiyatta birim fiyat zorunlu; hesaplanan kalemde gelen fiyat yok sayılır (sunucu hesaplar).
 if(priceSource==='manual') line.unit_price=decimalValue(item.unit_price,{scale:4},'INVALID_UNIT_PRICE');
 return line;
}
// Kalem listesi: en çok 100, kimlikler tekrar etmez.
function linesValue(value) {
 if(!Array.isArray(value) || value.length>MAX_LINES) throw bad('INVALID_LINES');
 const lines=value.map(lineValue);
 const ids=lines.filter(line=>line.id).map(line=>line.id);
 if(new Set(ids).size!==ids.length) throw bad('INVALID_LINES');
 return lines;
}
// Başlık alanları; full=true güncellemede (tam belge), false oluşturmada (verilmeyen alan varsayılandan dolar).
const HEADER_KEYS=['currency','vat_rate','validity_days','lead_time_value','lead_time_unit','delivery_place','freight_by','payment_terms','customer_rfq_no',
 'contact_name','contact_email','notes'];
function headerValue(body,{full}) {
 const header={};
 const has=key=>full || body[key]!==undefined;
 if(has('currency')) header.currency=choice(body.currency,CURRENCIES,'INVALID_CURRENCY');
 if(has('vat_rate')) header.vat_rate=decimalValue(body.vat_rate,{scale:2,max:100},'INVALID_VAT_RATE');
 if(has('validity_days')) header.validity_days=integerValue(body.validity_days,1,365,'INVALID_VALIDITY');
 if(has('lead_time_value') || has('lead_time_unit')) {
  const value=body.lead_time_value===undefined||body.lead_time_value===null?null:integerValue(body.lead_time_value,1,1000,'INVALID_LEAD_TIME');
  const unit=optionalChoice(body.lead_time_unit,LEAD_TIME_UNITS,'INVALID_LEAD_TIME');
  if((value===null)!==(unit===null)) throw bad('INVALID_LEAD_TIME');
  Object.assign(header,{lead_time_value:value,lead_time_unit:unit});
 }
 if(has('delivery_place')) header.delivery_place=optionalText(body.delivery_place,200,'INVALID_DELIVERY_PLACE');
 if(has('freight_by')) header.freight_by=optionalChoice(body.freight_by,FREIGHT,'INVALID_FREIGHT');
 if(has('payment_terms')) header.payment_terms=optionalText(body.payment_terms,300,'INVALID_PAYMENT_TERMS');
 if(has('customer_rfq_no')) header.customer_rfq_no=optionalText(body.customer_rfq_no,100,'INVALID_RFQ_NO');
 if(has('contact_name')) header.contact_name=optionalText(body.contact_name,120,'INVALID_CONTACT');
 if(has('contact_email')) {
  const email=optionalText(body.contact_email,254,'INVALID_CONTACT');
  if(email && !EMAIL.test(email)) throw bad('INVALID_CONTACT');
  header.contact_email=email?email.toLowerCase():null;
 }
 if(has('notes')) header.notes=body.notes===undefined||body.notes===null||(typeof body.notes==='string'&&!body.notes.trim())?null:requiredText(body.notes,4000,'INVALID_NOTES',{multiline:true});
 return header;
}
// Oluşturma: müşteri zorunlu; diğerleri isteğe bağlı (varsayılanlar serviste).
export function quoteCreateInput(body) {
 plainBody(body,['customer_id',...HEADER_KEYS,'lines']);
 return {customerId:bodyId(body.customer_id,'INVALID_CUSTOMER_ID'),header:headerValue(body,{full:false}),lines:body.lines===undefined?[]:linesValue(body.lines)};
}
// Kopyalama: gövde boş nesne (alan yok).
export function quoteCopyInput(body) {
 plainBody(body??{},[]);
}
// Güncelleme (yalnız taslak): tam belge + sürüm + kalemlerin tam listesi.
export function quoteUpdateInput(body) {
 plainBody(body,['version',...HEADER_KEYS,'lines']);
 return {version:versionValue(body.version),header:headerValue(body,{full:true}),lines:linesValue(body.lines)};
}
// Durum eylemleri: version + isteğe bağlı/zorunlu açıklama ve referans.
export function quoteActionInput(body,{reason=false,reference=false}={}) {
 plainBody(body,['version',...(reason?['reason']:[]),...(reference?['reference','note']:[])]);
 const input={version:versionValue(body.version)};
 if(reason) {
  if(body.reason===undefined || body.reason===null || (typeof body.reason==='string' && !body.reason.trim())) throw bad('REASON_REQUIRED');
  input.reason=requiredText(body.reason,1000,'INVALID_REASON',{multiline:true});
 }
 if(reference) {input.reference=optionalText(body.reference,100,'INVALID_REFERENCE');input.note=optionalText(body.note,1000,'INVALID_REASON');}
 return input;
}
// Revizyon numarası (yol parametresi).
export function revisionValue(value) {
 if(typeof value!=='string' || !/^[0-9]{1,4}$/.test(value)) throw bad('INVALID_REVISION');
 return Number(value);
}
// Teklif numarası (K-074): müşteri kodu + '-' + müşteri başına en az 3 haneli sıra (ör. ABC-001, ABC-1000). Eski ABC20260001 biçimi kayıtlarda kalır.
export const formatQuoteNumber=(prefix,sequence)=>prefix+'-'+String(sequence).padStart(3,'0');
// Çıktıdaki numara: revizyon (R1…) ve kalem sayısı eki (ör. ABC-001-R1-9KLM).
export const displayQuoteNumber=(number,revision,lineCount)=>number+(revision>0?'-R'+revision:'')+'-'+lineCount+'KLM';
// Varsayılan ödeme koşulu metni (müşterinin vadesinden).
export const paymentTermsText=days=>days===0?'Peşin':`Fatura tarihinden itibaren ${days} gün içerisinde`;

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / teklif girdi şeması (Adım 08, K-031).
 * Para, miktar ve oranlar yalnız string ondalık olarak kabul edilir; float reddedilir. Birim fiyat/maliyet ve miktar en çok
 * 4, oranlar 2 ondalık. Teklif başına en çok 100 kalem, kalem başına 20 maliyet satırı. Güncelleme tam belgedir (gönderilmeyen
 * isteğe bağlı alan boşaltılır) ve kalemleri tam liste olarak verir. Hesaplanan fiyatlı kalemde gelen birim fiyat yok sayılır.
 * Numara biçimleri ve varsayılan ödeme koşulu metni de buradadır (birim testleri bunları doğrudan sınar).
 */
