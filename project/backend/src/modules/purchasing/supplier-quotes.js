// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim ve kesin ondalık yardımcıları.
import { iso,trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Sipariş kalemiyle aynı kalem kuralları ve tarih / ondalık doğrulayıcıları (K-111).
import { lineInput,dateValue,decimalValue,PURCHASE_ORDER_CURRENCIES,MAX_ORDER_LINES } from './purchase-orders.js';
// TT-YYYY-NNNN (tedarikçi teklifi / teklif talebi; K-112). Satış teklifi ABC20260001 biçimindedir, karışmaz.
export const formatSupplierQuoteNumber=(year,value)=>`TT-${year}-${String(value).padStart(4,'0')}`;
export const SUPPLIER_QUOTE_STATUSES=Object.freeze(['draft','requested','answered','selected','not_selected','cancelled']);
// Açık (karşılaştırması sürebilir) durumlar.
const OPEN=['draft','requested','answered'];
// Bir istekte en çok tedarikçi.
export const MAX_QUOTE_SUPPLIERS=10;
const NUMBER=/^TT-[0-9]{4}-[0-9]{4,}$/;
// --- Girdi doğrulayıcıları ---
const optionalDate=value=>value===undefined||value===null||value===''?null:dateValue(value);
const absent=value=>value===undefined||value===null||value==='';
// Teklif isteği: 1–10 tedarikçi, ortak kalemler (sipariş kalemi kuralları; fiyat yok, fiyatı tedarikçi cevapta verir), cevap için son tarih, not.
export function quoteCreateInput(body) {
 plainBody(body,['supplier_ids','reply_by','notes','lines']);
 if(!Array.isArray(body.supplier_ids) || !body.supplier_ids.length) throw bad('SUPPLIERS_REQUIRED');
 if(body.supplier_ids.length>MAX_QUOTE_SUPPLIERS) throw bad('TOO_MANY_SUPPLIERS');
 const supplierIds=body.supplier_ids.map(id=>bodyId(id,'INVALID_SUPPLIER'));
 if(new Set(supplierIds).size!==supplierIds.length) throw bad('DUPLICATE_SUPPLIER');
 if(!Array.isArray(body.lines) || !body.lines.length) throw bad('LINES_REQUIRED');
 if(body.lines.length>MAX_ORDER_LINES) throw bad('TOO_MANY_LINES');
 const lines=body.lines.map(line=>{
  if(line!==null && typeof line==='object' && !absent(line.unit_price)) throw bad('LINE_FIELD_NOT_ALLOWED');
  return lineInput(line);
 });
 const requests=lines.map(l=>l.requestId).filter(Boolean);
 if(new Set(requests).size!==requests.length) throw bad('DUPLICATE_PURCHASE_REQUEST');
 return {supplierIds,replyBy:optionalDate(body.reply_by),notes:optionalText(body.notes,1000,'INVALID_NOTES'),lines};
}
const versionInput=body=>{plainBody(body,['version']);return {version:versionValue(body.version)};};
export function quoteRequestInput(body) {
 plainBody(body,['version','requested_on']);
 return {version:versionValue(body.version),requestedOn:dateValue(body.requested_on)};
}
// Teslim süresi (gün): boş veya 0–3650 tam sayı.
function leadDays(value) {
 if(absent(value)) return null;
 const number=typeof value==='string'&&/^[0-9]{1,4}$/.test(value.trim())?Number(value.trim()):value;
 if(!Number.isInteger(number) || number<0 || number>3650) throw bad('INVALID_LEAD_DAYS');
 return number;
}
// Tedarikçi cevabı: para birimi, teklif no, geçerlilik, şartlar ve kalem başına birim fiyat + teslim süresi. Boş fiyat = o kaleme teklif verilmedi.
export function quoteAnswerInput(body) {
 plainBody(body,['version','currency','supplier_reference','valid_until','payment_terms','delivery_terms','lines']);
 if(!PURCHASE_ORDER_CURRENCIES.includes(body.currency)) throw bad('INVALID_CURRENCY');
 if(!Array.isArray(body.lines) || !body.lines.length || body.lines.length>MAX_ORDER_LINES) throw bad('LINES_REQUIRED');
 const lines=body.lines.map(line=>{
  if(line===null || typeof line!=='object' || Array.isArray(line)) throw bad('INVALID_LINE');
  plainBody(line,['id','unit_price','lead_days']);
  return {id:bodyId(line.id,'INVALID_LINE'),unitPrice:absent(line.unit_price)?null:decimalValue(line.unit_price,'INVALID_PRICE',{positive:false}),leadDays:leadDays(line.lead_days)};
 });
 if(new Set(lines.map(l=>l.id)).size!==lines.length) throw bad('DUPLICATE_LINE');
 if(!lines.some(l=>l.unitPrice!==null)) throw bad('QUOTE_PRICE_REQUIRED');
 return {version:versionValue(body.version),currency:body.currency,supplierReference:optionalText(body.supplier_reference,80,'INVALID_SUPPLIER_REFERENCE'),
  validUntil:optionalDate(body.valid_until),paymentTerms:optionalText(body.payment_terms,200,'INVALID_PAYMENT_TERMS'),
  deliveryTerms:optionalText(body.delivery_terms,200,'INVALID_DELIVERY_TERMS'),lines};
}
const cancelInput=body=>{plainBody(body,['version','reason']);
 if(absent(body.reason) || (typeof body.reason==='string'&&!body.reason.trim())) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON')};};
export function addSupplierInput(body) {
 plainBody(body,['supplier_id']);
 return {supplierId:bodyId(body.supplier_id,'INVALID_SUPPLIER')};
}
// --- Sorgular ---
const QUOTE_COLUMNS=`q.id::text AS id,q.number,q.group_no,q.status,q.notes,to_char(q.reply_by,'YYYY-MM-DD') AS reply_by,q.version,q.created_at,cu.full_name AS created_by_name,
 to_char(q.requested_on,'YYYY-MM-DD') AS requested_on,q.requested_at,ru.full_name AS requested_by_name,
 q.currency,q.supplier_reference,to_char(q.valid_until,'YYYY-MM-DD') AS valid_until,q.payment_terms,q.delivery_terms,q.answered_at,au.full_name AS answered_by_name,
 q.selected_at,su.full_name AS selected_by_name,q.closed_at,q.close_reason,
 CASE WHEN o.id IS NULL THEN NULL ELSE o.id::text END AS order_id,o.number AS order_number,o.status AS order_status,
 q.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,
 (SELECT count(*) FROM purchasing.supplier_quote_lines l WHERE l.quote_id=q.id)::int AS line_count,
 (SELECT count(*) FROM purchasing.supplier_quote_lines l WHERE l.quote_id=q.id AND l.unit_price IS NOT NULL)::int AS priced_count,
 (SELECT COALESCE(sum(round(l.quantity*l.unit_price,2)),0) FROM purchasing.supplier_quote_lines l WHERE l.quote_id=q.id)::text AS total,
 (SELECT max(l.lead_days) FROM purchasing.supplier_quote_lines l WHERE l.quote_id=q.id AND l.unit_price IS NOT NULL) AS max_lead_days`;
const QUOTE_FROM=`purchasing.supplier_quotes q JOIN purchasing.suppliers s ON s.id=q.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
 LEFT JOIN purchasing.orders o ON o.id=q.order_id LEFT JOIN system.users cu ON cu.id=q.created_by LEFT JOIN system.users ru ON ru.id=q.requested_by
 LEFT JOIN system.users au ON au.id=q.answered_by LEFT JOIN system.users su ON su.id=q.selected_by`;
const LINE_COLUMNS=`l.id::text AS id,l.quote_id::text AS quote_id,l.line_no,l.kind,l.quantity::text AS quantity,to_char(l.expected_on,'YYYY-MM-DD') AS expected_on,l.notes,
 l.description,l.material_from,l.unit_price::text AS unit_price,round(l.quantity*l.unit_price,2)::text AS line_total,l.lead_days,
 l.operation_id::text AS operation_id,op.step_no,op.execution,COALESCE(ot.name,pt.name) AS operation_name,op.status AS operation_status,sl.part_no,sl.description AS part_name,
 i.id::text AS item_id,i.code AS item_code,i.name AS item_name,i.kind AS item_kind,i.material_grade,i.dimensions,
 r.id::text AS request_id,r.number AS request_number,r.status AS request_status,
 CASE WHEN w.id IS NULL THEN NULL ELSE w.id::text END AS work_order_id,w.number AS work_order_number`;
const LINE_FROM=`purchasing.supplier_quote_lines l LEFT JOIN stock.items i ON i.id=l.item_id LEFT JOIN purchasing.requests r ON r.id=l.request_id
 LEFT JOIN production.work_orders w ON w.id=COALESCE(l.work_order_id,r.work_order_id) LEFT JOIN sales.order_lines sl ON sl.id=w.order_line_id
 LEFT JOIN production.work_order_operations op ON op.id=l.operation_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id`;
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const money=value=>{const text=trimDecimal(value)??'0';const [whole,fraction='']=text.split('.');return whole+'.'+(fraction+'00').slice(0,2);};
export const presentQuoteLine=row=>({id:row.id,line_no:row.line_no,kind:row.kind,quantity:trimDecimal(row.quantity),expected_on:row.expected_on??null,notes:row.notes??null,
 description:row.description??null,material_from:row.material_from??null,
 unit_price:trimDecimal(row.unit_price),line_total:row.line_total===null||row.line_total===undefined?null:money(row.line_total),lead_days:row.lead_days??null,
 item:row.item_id?{id:row.item_id,code:row.item_code,name:row.item_name,kind:row.item_kind,material_grade:row.material_grade??null,dimensions:row.dimensions??null}:null,
 operation:row.operation_id?{id:row.operation_id,step_no:row.step_no,name:row.operation_name??null,execution:row.execution,status:row.operation_status}:null,
 request:row.request_id?{id:row.request_id,number:row.request_number,status:row.request_status}:null,
 work_order:row.work_order_id?{id:row.work_order_id,number:row.work_order_number,part_no:row.part_no??null,part_name:row.part_name??null}:null});
export const presentQuote=(row,lines=null)=>({id:row.id,number:row.number,group_no:row.group_no,status:row.status,version:row.version,
 supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name},notes:row.notes??null,reply_by:row.reply_by??null,
 created_at:iso(row.created_at),created_by:row.created_by_name??null,requested_on:row.requested_on??null,requested_at:iso(row.requested_at),requested_by:row.requested_by_name??null,
 currency:row.currency??null,supplier_reference:row.supplier_reference??null,valid_until:row.valid_until??null,payment_terms:row.payment_terms??null,delivery_terms:row.delivery_terms??null,
 answered_at:iso(row.answered_at),answered_by:row.answered_by_name??null,selected_at:iso(row.selected_at),selected_by:row.selected_by_name??null,
 closed_at:iso(row.closed_at),close_reason:row.close_reason??null,order:row.order_id?{id:row.order_id,number:row.order_number,status:row.order_status}:null,
 line_count:row.line_count,priced_line_count:row.priced_count??0,total:row.currency?money(row.total):null,max_lead_days:row.max_lead_days??null,
 // Cevap gecikti: istendi, cevap için son tarih geçti. Süresi doldu: cevaplandı, geçerlilik tarihi geçti (seçilemez).
 reply_late:row.status==='requested'&&Boolean(row.reply_by)&&row.reply_by<today(),
 expired:row.status==='answered'&&Boolean(row.valid_until)&&row.valid_until<today(),
 ...(lines?{lines}:{})});
// Tedarikçi teklifi servisi (HTTP). orders: satın alma siparişi servisi (seçimde taslak sipariş açar, kalem denetimi).
export function createSupplierQuotes(db,{suppliers,orders,companyProfile}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'purchasing.supplier_quotes',...entry,actorId:context.actor.id,requestId:context.requestId});
 const year=async t=>(await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t))[0].year;
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM purchasing.supplier_quotes WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  return (await query(`SELECT ${QUOTE_COLUMNS} FROM ${QUOTE_FROM} WHERE q.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 }
 const lines=(id,t)=>query(`SELECT ${LINE_COLUMNS} FROM ${LINE_FROM} WHERE l.quote_id=CAST(:id AS bigint) ORDER BY l.line_no`,{id},t);
 const detail=async(id,t)=>{const row=found(await get(id,t));return presentQuote(row,(await lines(id,t)).map(presentQuoteLine));};
 const locked=async(t,id,version,statuses)=>{const row=found(await get(id,t,{lock:true}));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,'SUPPLIER_QUOTE_STATUS_INVALID');
  return row;};
 // Karşılaştırma grubunun bütün teklifleri sabit sırayla kilitlenir (seçim / tedarikçi ekleme aynı anda iki kazanan üretmesin).
 const lockGroup=(t,groupNo)=>write('SELECT id::text AS id,status,supplier_id::text AS supplier_id FROM purchasing.supplier_quotes WHERE group_no=:groupNo ORDER BY id FOR UPDATE',{groupNo},t);
 // Tedarikçi teklif isteği için etkin olmalı; onay şartı (K-075) siparişin onayında aranır.
 async function activeSupplier(t,id) {
  const supplier=await suppliers.getForWork(t,id);
  if(!supplier) throw new HttpError(422,'INVALID_SUPPLIER');
  if(!supplier.active) throw new HttpError(422,'SUPPLIER_INACTIVE');
  return supplier;
 }
 // Kalemler sipariş kuralıyla denetlenir; talep başka bir etkin sipariş kalemine bağlıysa teklif istenmez (PURCHASE_REQUEST_ON_ORDER).
 // Aynı talep birden çok teklif isteğinde olabilir (karşılaştırmanın amacı); siparişe çevrilince tek siparişe bağlanır.
 async function newQuote(t,context,{supplierId,groupNo,replyBy,notes,lines:input}) {
  const value=await year(t), number=formatSupplierQuoteNumber(value,await nextNumber(t,{kind:'purchasing.supplier-quote',year:value,actorId:context.actor.id}));
  const group=groupNo??number;
  const [row]=await write(`INSERT INTO purchasing.supplier_quotes(created_by,updated_by,number,group_no,supplier_id,reply_by,notes)
   VALUES(:actorId,:actorId,:number,:group,CAST(:supplierId AS bigint),CAST(:replyBy AS date),:notes) RETURNING id::text AS id`,
   {actorId:context.actor.id,number,group,supplierId,replyBy,notes},t);
  let lineNo=0;
  for(const line of input) await write(`INSERT INTO purchasing.supplier_quote_lines(created_by,updated_by,quote_id,line_no,kind,item_id,request_id,work_order_id,operation_id,material_from,description,
    quantity,expected_on,notes)
   VALUES(:actorId,:actorId,CAST(:quoteId AS bigint),:lineNo,:kind,CAST(:itemId AS bigint),CAST(:requestId AS bigint),CAST(:workOrderId AS bigint),CAST(:operationId AS bigint),:materialFrom,:description,
    CAST(:quantity AS numeric),CAST(:expectedOn AS date),:notes) RETURNING id`,
   {actorId:context.actor.id,quoteId:row.id,lineNo:++lineNo,workOrderId:null,...line,notes:line.notes??null},t);
  await audit(t,context,{action:'purchasing.supplier-quote.created',entityId:row.id,after:{number,group_no:group,status:'draft',supplier_id:supplierId,reply_by:replyBy,
   lines:input.map((l,i)=>({line_no:i+1,kind:l.kind,item_id:l.itemId,request_id:l.requestId,operation_id:l.operationId,material_from:l.materialFrom,description:l.description,
    quantity:l.quantity,expected_on:l.expectedOn}))}});
  return {id:row.id,number,group_no:group,status:'draft',version:0};
 }
 // Kayıtlı kalemden (tedarikçi ekleme ve seçim) servis girdisi.
 const lineFromRow=l=>({kind:l.kind,itemId:l.item_id??null,requestId:l.request_id??null,operationId:l.operation_id??null,materialFrom:l.material_from??null,
  description:['service','part'].includes(l.kind)?l.description:null,quantity:trimDecimal(l.quantity),unitPrice:null,expectedOn:l.expected_on??null,notes:l.notes??null});
 return Object.freeze({
  async list(rawQuery) {
   onlyQuery(rawQuery,['status','supplier_id','group','limit','offset']);
   if(rawQuery.status!==undefined && ![...SUPPLIER_QUOTE_STATUSES,'active','all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), status=rawQuery.status??'active', where=[], values={limit:page.limit+1,offset:page.offset};
   if(status==='active') where.push(`q.status IN ('draft','requested','answered')`); else if(status!=='all'){where.push('q.status=:status');values.status=status;}
   if(rawQuery.supplier_id){where.push('q.supplier_id=CAST(:supplierId AS bigint)');values.supplierId=bodyId(rawQuery.supplier_id,'INVALID_FILTER');}
   if(rawQuery.group!==undefined){if(!NUMBER.test(rawQuery.group)) throw bad('INVALID_FILTER');where.push('q.group_no=:group');values.group=rawQuery.group;}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT ${QUOTE_COLUMNS} FROM ${QUOTE_FROM} ${sql}
    ORDER BY q.group_no DESC,q.id LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(row=>presentQuote(row)),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  // Ayrıntı ve aynı gruptaki diğer teklifler (karşılaştırma için kısa özet).
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=await detail(value,t);
    const group=await query(`SELECT ${QUOTE_COLUMNS} FROM ${QUOTE_FROM} WHERE q.group_no=:group ORDER BY q.id`,{group:item.group_no},t);
    return {item:{...item,group:group.map(row=>presentQuote(row))}};
   });
  },
  // Karşılaştırma: gruptaki bütün teklifler kalemleriyle (kalemler teklif açılışından sonra değişmez; aynı sıra numarası aynı kalemdir).
  async compare(rawQuery) {
   onlyQuery(rawQuery,['group']);
   if(typeof rawQuery.group!=='string' || !NUMBER.test(rawQuery.group)) throw bad('INVALID_FILTER');
   return transaction(async t=>{
    const rows=await query(`SELECT ${QUOTE_COLUMNS} FROM ${QUOTE_FROM} WHERE q.group_no=:group ORDER BY q.id`,{group:rawQuery.group},t);
    if(!rows.length) throw new HttpError(404,'NOT_FOUND');
    const all=await query(`SELECT ${LINE_COLUMNS} FROM ${LINE_FROM} JOIN purchasing.supplier_quotes g ON g.id=l.quote_id WHERE g.group_no=:group ORDER BY l.quote_id,l.line_no`,{group:rawQuery.group},t);
    return {group_no:rawQuery.group,items:rows.map(row=>presentQuote(row,all.filter(l=>l.quote_id===row.id).map(presentQuoteLine)))};
   });
  },
  // Teklif talebi formu (FRM-05 düzeni, "teklif talebi"; fiyatsız): firma bilgileri, tedarikçi adresi ve ilk ilgili kişisi.
  async document(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=await detail(value,t), {profile}=await companyProfile.get(t);
    const [party]=await query(`SELECT p.legal_name,p.tax_id,p.kind,
     (SELECT concat_ws(', ',a.address,a.city) FROM accounting.party_addresses a WHERE a.party_id=p.id ORDER BY (a.kind='billing') DESC,a.id LIMIT 1) AS address,
     c.name AS contact_name,c.email AS contact_email,c.phone AS contact_phone
     FROM purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id
     LEFT JOIN LATERAL (SELECT name,email,phone FROM accounting.party_contacts x WHERE x.party_id=p.id ORDER BY x.id LIMIT 1) c ON true WHERE s.id=CAST(:id AS bigint)`,{id:item.supplier.id},t);
    // Form tedarikçiye gider: fiyat, tutar ve diğer tedarikçiler basılmaz.
    const printable={...item,kind:'quote',total:null,lines:item.lines.map(l=>({...l,unit_price:null,line_total:null,lead_days:null}))};
    return {item:printable,supplier:{legal_name:party.legal_name,tax_id:party.kind==='company'?party.tax_id??null:null,address:party.address??null,
     contact:party.contact_name?{name:party.contact_name,email:party.contact_email??null,phone:party.contact_phone??null}:null},
     company:profile?{legal_name:profile.legal_name,short_name:profile.short_name,address:profile.address,tax_office:profile.tax_office??null,tax_id:profile.tax_id??null,
      phone:profile.phone??null,email:profile.email??null}:null};
   });
  },
  // Teklif isteği: seçilen her tedarikçi için aynı kalemlerle ayrı taslak; hepsi ilk teklifin numarasıyla aynı karşılaştırma grubunda.
  async create(context,body) {
   const input=quoteCreateInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-quotes.create',parts:{body:input}},async t=>{
    for(const id of input.supplierIds) await activeSupplier(t,id);
    await orders.checkLinesInTransaction(t,input);
    const created=[];
    for(const supplierId of input.supplierIds) created.push(await newQuote(t,context,{...input,supplierId,groupNo:created[0]?.number??null}));
    return {status:201,body:{group_no:created[0].number,items:created.map(({id,number,status,version})=>({id,number,status,version}))}};
   });
  },
  // Gruba tedarikçi ekleme: aynı kalemlerle (fiyatsız) yeni taslak. Grupta teklif seçilmişse veya tedarikçi grupta açık / seçilmiş teklife sahipse reddedilir.
  async addSupplier(context,id,body) {
   const targetId=recordId(id), input=addSupplierInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-quotes.add-supplier',parts:{id:targetId,body:input}},async t=>{
    const source=found(await get(targetId,t));
    const group=await lockGroup(t,source.group_no);
    if(group.some(q=>q.status==='selected')) throw new HttpError(409,'SUPPLIER_QUOTE_GROUP_CLOSED');
    if(group.some(q=>q.supplier_id===input.supplierId && q.status!=='cancelled')) throw new HttpError(409,'SUPPLIER_ALREADY_IN_GROUP');
    await activeSupplier(t,input.supplierId);
    const copy={lines:(await lines(targetId,t)).map(lineFromRow)};
    await orders.checkLinesInTransaction(t,copy);
    const created=await newQuote(t,context,{supplierId:input.supplierId,groupNo:source.group_no,replyBy:source.reply_by??null,notes:source.notes??null,lines:copy.lines});
    return {status:201,body:{id:created.id,number:created.number,group_no:source.group_no,status:'draft',version:0}};
   });
  },
  // Tedarikçiye istendi: istek tarihi verilir (form basılıp tedarikçiye iletilir). İleri tarih olamaz; cevap için son tarih istek tarihinden önce olamaz.
  async request(context,id,body) {
   const targetId=recordId(id), input=quoteRequestInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-quotes.request',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    await activeSupplier(t,row.supplier_id);
    if(input.requestedOn>today() || (row.reply_by && row.reply_by<input.requestedOn)) throw new HttpError(422,'INVALID_DATE');
    await write(`UPDATE purchasing.supplier_quotes SET status='requested',requested_on=CAST(:requestedOn AS date),requested_at=now(),requested_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,requestedOn:input.requestedOn,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.supplier-quote.requested',entityId:targetId,before:{status:'draft'},after:{status:'requested',number:row.number,requested_on:input.requestedOn}});
    return {status:200,body:{id:targetId,number:row.number,status:'requested',version:row.version+1}};
   });
  },
  // Tedarikçi cevabı (fiyat): istendi veya cevaplandı (düzeltme) durumunda. Her kalem bir kez ve hepsi gönderilir; en az bir kalem fiyatlı.
  // Geçerlilik tarihi istek tarihinden önce olamaz. Önceki / yeni fiyatlar audit'e yazılır.
  async answer(context,id,body) {
   const targetId=recordId(id), input=quoteAnswerInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-quotes.answer',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['requested','answered']);
    const current=await lines(targetId,t), byId=new Map(current.map(l=>[l.id,l]));
    if(input.lines.length!==current.length || input.lines.some(l=>!byId.has(l.id))) throw new HttpError(422,'INVALID_LINE');
    if(input.validUntil && input.validUntil<row.requested_on) throw new HttpError(422,'INVALID_DATE');
    const before=[],after=[];
    for(const line of input.lines) {
     const old=byId.get(line.id);
     await write(`UPDATE purchasing.supplier_quote_lines SET unit_price=CAST(:price AS numeric),lead_days=CAST(:leadDays AS integer),updated_at=now(),updated_by=:actorId
      WHERE id=CAST(:id AS bigint) RETURNING id`,{price:line.unitPrice,leadDays:line.leadDays,id:line.id,actorId:context.actor.id},t);
     before.push({line_no:old.line_no,unit_price:trimDecimal(old.unit_price),lead_days:old.lead_days??null});
     after.push({line_no:old.line_no,unit_price:line.unitPrice===null?null:trimDecimal(line.unitPrice),lead_days:line.leadDays});
    }
    await write(`UPDATE purchasing.supplier_quotes SET status='answered',currency=:currency,supplier_reference=:supplierReference,valid_until=CAST(:validUntil AS date),
     payment_terms=:paymentTerms,delivery_terms=:deliveryTerms,answered_at=now(),answered_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{...input,id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:row.status==='answered'?'purchasing.supplier-quote.answer-corrected':'purchasing.supplier-quote.answered',entityId:targetId,
     before:{status:row.status,currency:row.currency??null,supplier_reference:row.supplier_reference??null,valid_until:row.valid_until??null,lines:before},
     after:{status:'answered',number:row.number,currency:input.currency,supplier_reference:input.supplierReference,valid_until:input.validUntil,
      payment_terms:input.paymentTerms,delivery_terms:input.deliveryTerms,lines:after}});
    return {status:200,body:{id:targetId,number:row.number,status:'answered',version:row.version+1}};
   });
  },
  // Seçim: cevaplanmış ve süresi geçmemiş teklif taslak SAS siparişine çevrilir. Siparişe yalnız fiyat verilmiş kalemler gider; sipariş fiyatsız açılır (K-110),
  // fiyat teklifte kalır. Para birimi, tedarikçi teklif no ve şartlar siparişe taşınır. Gruptaki açık diğer teklifler "seçilmedi" olur.
  async select(context,id,body) {
   const targetId=recordId(id), input=versionInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-quotes.select',parts:{id:targetId,body:input},
    conflicts:{purchase_order_lines_request_unique:'PURCHASE_REQUEST_ON_ORDER'}},async t=>{
    const first=found(await get(targetId,t));
    const group=await lockGroup(t,first.group_no);
    if(group.some(q=>q.status==='selected')) throw new HttpError(409,'SUPPLIER_QUOTE_GROUP_CLOSED');
    const row=await locked(t,targetId,input.version,['answered']);
    if(row.valid_until && row.valid_until<today()) throw new HttpError(409,'SUPPLIER_QUOTE_EXPIRED');
    const priced=(await lines(targetId,t)).filter(l=>l.unit_price!==null);
    const order=await orders.createDraftInTransaction(t,context,{supplierId:row.supplier_id,currency:row.currency,supplierReference:row.supplier_reference??null,expectedOn:null,
     paymentTerms:row.payment_terms??null,deliveryTerms:row.delivery_terms??null,notes:row.notes??null,lines:priced.map(lineFromRow)},{source:{number:row.number}});
    await write(`UPDATE purchasing.supplier_quotes SET status='selected',selected_at=now(),selected_by=:actorId,order_id=CAST(:orderId AS bigint),version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,orderId:order.id,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.supplier-quote.selected',entityId:targetId,before:{status:'answered'},
     after:{status:'selected',number:row.number,order_number:order.number,lines:priced.map(l=>l.line_no)}});
    const reason=`${row.number} seçildi (${order.number}).`;
    for(const other of group.filter(q=>q.id!==targetId && OPEN.includes(q.status))) {
     const [closed]=await write(`UPDATE purchasing.supplier_quotes SET status='not_selected',closed_at=now(),close_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
      WHERE id=CAST(:id AS bigint) RETURNING number`,{id:other.id,reason,actorId:context.actor.id},t);
     await audit(t,context,{action:'purchasing.supplier-quote.not-selected',entityId:other.id,reason,before:{status:other.status},after:{status:'not_selected',number:closed.number}});
    }
    return {status:200,body:{id:targetId,number:row.number,status:'selected',version:row.version+1,order:{id:order.id,number:order.number}}};
   });
  },
  // İptal: taslak, istenmiş veya cevaplanmış teklif gerekçeyle kapanır. Grubun diğer teklifleri etkilenmez.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-quotes.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,OPEN);
    await write(`UPDATE purchasing.supplier_quotes SET status='cancelled',closed_at=now(),close_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.supplier-quote.cancelled',entityId:targetId,reason:input.reason,before:{status:row.status},after:{status:'cancelled',number:row.number}});
    return {status:200,body:{id:targetId,number:row.number,status:'cancelled',version:row.version+1}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / tedarikçi teklifi (K-112; PDF Paket 07). Tablolar purchasing.supplier_quotes ve purchasing.supplier_quote_lines.
 * Akış: açık talepler (ve fason / dış proses / hazır parça / hizmet kalemleri) bir veya birkaç tedarikçiye istenir (tedarikçi başına TT teklifi, ortak group_no)
 * → teklif talebi formu basılıp iletilir (istendi) → tedarikçinin fiyatı girilir (cevaplandı; kalem başına birim fiyat ve teslim süresi, boş = teklif yok)
 * → grup kalem kalem karşılaştırılır → seçilen teklif taslak SAS siparişine çevrilir (fiyatsız; K-110), gruptaki diğerleri "seçilmedi" olur.
 * Kalem kuralları ve talep bağı satın alma siparişinden gelir (purchase-orders.js checkLinesInTransaction / createDraftInTransaction).
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir; seçim ve tedarikçi ekleme grubu kilitler.
 */
