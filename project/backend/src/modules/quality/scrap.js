// Hurda (K-125; AS9100 8.7.1): hurda kaydı (UYG hurda kararı / yeniden işlemde kabul edilmeyen adet kendiliğinden; stok partisinden elle, stoktan düşer),
// hurdaya ayrıldı → hurda alanında → imha edildi (yöntem, kişi, gün); birim maliyet (satın alma fiyatı / iş emri malzeme maliyeti / elle); hurda satışı; aylık rapor.
// Tablolar: quality.scrap_records, quality.scrap_sales; stok hareketi stock.movements 'scrap'.
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal,units,unitsText } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { activeReference } from '../../core/definitions.js';
import { dayValue } from './audits.js';

export const SCRAP_STATUSES=Object.freeze(['segregated','quarantined','destroyed']);
export const SCRAP_SOURCES=Object.freeze(['nonconformance','stock']);
export const DESTRUCTION_METHODS=Object.freeze(['cut','crushed','painted','other']);
export const COST_SOURCES=Object.freeze(['purchase_price','work_order_material','manual']);
export const CURRENCIES=Object.freeze(['TRY','USD','EUR']);
export const SALE_MATERIALS=Object.freeze(['aluminum','steel','stainless','titanium','copper_brass','other']);
export const SALE_FORMS=Object.freeze(['chips','pieces','mixed']);
export const REPORT_MAX_MONTHS=36;
// HRD-YYYY-NNNN (hurda kaydı), HST-YYYY-NNNN (hurda satışı).
export const formatScrapNumber=(year,value)=>`HRD-${year}-${String(value).padStart(4,'0')}`;
export const formatScrapSaleNumber=(year,value)=>`HST-${year}-${String(value).padStart(4,'0')}`;

// Ondalık metin: en çok `whole` tam, `scale` ondalık basamak; positive ise sıfır olamaz.
export function decimalText(value,code,{whole=14,scale=4,positive=true}={}) {
 if(typeof value!=='string') throw bad(code);
 const text=value.trim();
 if(!new RegExp(`^[0-9]{1,${whole}}(\\.[0-9]{1,${scale}})?$`).test(text)) throw bad(code);
 const [w,f='']=text.split('.'), normalized=String(BigInt(w))+(f?'.'+f:'');
 if(positive && !/[1-9]/.test(normalized)) throw bad(code);
 return normalized;
}
const currencyValue=(value,code='INVALID_CURRENCY')=>{if(!CURRENCIES.includes(value)) throw bad(code);return value;};
const optionalId=(value,code)=>value===undefined||value===null||value===''?null:bodyId(value,code);
// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
export function createInput(body) {
 plainBody(body,['lot_id','quantity','reason_id','description']);
 return {lotId:bodyId(body.lot_id,'INVALID_LOT'),quantity:decimalText(body.quantity,'INVALID_QUANTITY'),reasonId:optionalId(body.reason_id,'INVALID_REASON_CODE'),
  description:requiredText(body.description,2000,'INVALID_SCRAP_DESCRIPTION',{multiline:true})};
}
export function quarantineInput(body) {
 plainBody(body,['version','location','staff_id']);
 return {version:versionValue(body.version),location:requiredText(body.location,200,'INVALID_QUARANTINE_LOCATION'),staffId:bodyId(body.staff_id,'INVALID_STAFF')};
}
export function destroyInput(body) {
 plainBody(body,['version','destroyed_on','method','note','staff_id']);
 if(!DESTRUCTION_METHODS.includes(body.method)) throw bad('INVALID_DESTRUCTION_METHOD');
 const note=optionalText(body.note,1000,'INVALID_DESTRUCTION_NOTE');
 if(body.method==='other' && !note) throw bad('DESTRUCTION_NOTE_REQUIRED');
 return {version:versionValue(body.version),destroyedOn:dayValue(body.destroyed_on,'INVALID_DESTROYED_ON'),method:body.method,note,staffId:bodyId(body.staff_id,'INVALID_STAFF')};
}
export function costInput(body) {
 plainBody(body,['version','unit_cost','currency']);
 return {version:versionValue(body.version),unitCost:decimalText(body.unit_cost,'INVALID_UNIT_COST',{positive:false}),currency:currencyValue(body.currency)};
}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','source','limit','offset']);
 if(query.status!==undefined && ![...SCRAP_STATUSES,'open','all'].includes(query.status)) throw bad('INVALID_FILTER');
 if(query.source!==undefined && query.source!=='' && !SCRAP_SOURCES.includes(query.source)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',source:query.source||null,...paging(query)};
}
export function saleInput(body) {
 plainBody(body,['sold_on','buyer','material','form','weight_kg','amount','currency','document_no','note']);
 if(!SALE_MATERIALS.includes(body.material)) throw bad('INVALID_SALE_MATERIAL');
 if(!SALE_FORMS.includes(body.form)) throw bad('INVALID_SALE_FORM');
 const given=v=>v!==undefined&&v!==null&&v!=='';
 if(given(body.amount)!==given(body.currency)) throw bad('AMOUNT_CURRENCY_TOGETHER');
 return {soldOn:dayValue(body.sold_on,'INVALID_SOLD_ON'),buyer:requiredText(body.buyer,200,'INVALID_BUYER'),material:body.material,form:body.form,
  weightKg:decimalText(body.weight_kg,'INVALID_WEIGHT',{whole:9,scale:3}),amount:given(body.amount)?decimalText(body.amount,'INVALID_AMOUNT',{whole:12,scale:2,positive:false}):null,
  currency:given(body.currency)?currencyValue(body.currency):null,documentNo:optionalText(body.document_no,50,'INVALID_DOCUMENT_NO'),note:optionalText(body.note,1000,'INVALID_NOTES')};
}
export function saleCancelInput(body) {plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:requiredText(body.reason,500,'INVALID_CANCEL_REASON')};}
export function salesQuery(query={}) {
 onlyQuery(query,['q','status','limit','offset']);
 if(query.status!==undefined && !['recorded','cancelled','all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'recorded',...paging(query)};
}
// Rapor aralığı: YYYY-MM; verilmezse son 12 ay (bu ay dahil). En çok 36 ay.
const MONTH=/^[0-9]{4}-(0[1-9]|1[0-2])$/;
const monthIndex=text=>Number(text.slice(0,4))*12+Number(text.slice(5,7))-1;
const monthText=index=>`${Math.floor(index/12)}-${String(index%12+1).padStart(2,'0')}`;
export function reportQuery(query={},currentMonth) {
 onlyQuery(query,['from','to']);
 for(const key of ['from','to']) if(query[key]!==undefined && !MONTH.test(query[key])) throw bad('INVALID_MONTH');
 const to=query.to??currentMonth, from=query.from??monthText(monthIndex(to)-11);
 if(monthIndex(from)>monthIndex(to)) throw bad('INVALID_MONTH');
 if(monthIndex(to)-monthIndex(from)+1>REPORT_MAX_MONTHS) throw bad('REPORT_RANGE_TOO_LONG');
 return {from,to,months:Array.from({length:monthIndex(to)-monthIndex(from)+1},(_,i)=>monthText(monthIndex(from)+i))};
}

const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const COLUMNS=`s.id::text AS id,s.number,s.source,s.quantity::text AS quantity,s.description,s.status,s.version,s.created_at,cu.full_name AS created_by_name,
 s.unit_cost::text AS unit_cost,s.currency,s.cost_source,
 s.reason_id::text AS reason_id,sr.code AS reason_code,sr.name AS reason_name,
 s.nonconformance_id::text AS nc_id,n.number AS nc_number,n.disposition AS nc_disposition,w.id::text AS work_order_id,w.number AS work_order_number,ol.part_no,ol.description AS part_name,
 op.step_no,mc.code AS machine_code,mc.name AS machine_name,
 s.lot_id::text AS lot_id,lt.gkk_number,lt.lot_no,i.code AS item_code,i.name AS item_name,
 s.quarantine_location,s.quarantined_at,qu.full_name AS quarantined_by_name,qs.full_name AS quarantined_by_staff,
 s.destroyed_on::text AS destroyed_on,s.destruction_method,s.destruction_note,s.destroyed_at,du.full_name AS destroyed_by_name,ds.full_name AS destroyed_by_staff`;
// Tezgâh: raporun ayarı ya da adet kaydının ayarı.
const FROM=`quality.scrap_records s LEFT JOIN system.users cu ON cu.id=s.created_by LEFT JOIN system.scrap_reasons sr ON sr.id=s.reason_id
 LEFT JOIN quality.nonconformances n ON n.id=s.nonconformance_id LEFT JOIN production.work_orders w ON w.id=n.work_order_id LEFT JOIN sales.order_lines ol ON ol.id=w.order_line_id
 LEFT JOIN production.work_order_operations op ON op.id=n.operation_id LEFT JOIN production.operation_entries en ON en.id=n.entry_id
 LEFT JOIN production.operation_setups su ON su.id=COALESCE(n.setup_id,en.setup_id) LEFT JOIN system.machines mc ON mc.id=su.machine_id
 LEFT JOIN stock.lots lt ON lt.id=s.lot_id LEFT JOIN stock.items i ON i.id=lt.item_id
 LEFT JOIN system.users qu ON qu.id=s.quarantined_by LEFT JOIN system.staff qs ON qs.id=s.quarantined_by_staff_id
 LEFT JOIN system.users du ON du.id=s.destroyed_by LEFT JOIN system.staff ds ON ds.id=s.destroyed_by_staff_id`;
const costTotal=(quantity,unitCost)=>{
 if(unitCost===null||unitCost===undefined) return null;
 const cents=(units(quantity)*units(unitCost)+500000n)/1000000n;// 4+4 basamak → 2 basamak, yarım yukarı
 return (cents/100n).toString()+'.'+String(cents%100n).padStart(2,'0');
};
const present=row=>({id:row.id,number:row.number,source:row.source,quantity:trimDecimal(row.quantity),description:row.description??null,status:row.status,version:row.version,
 reason:row.reason_id?{id:row.reason_id,code:row.reason_code,name:row.reason_name}:null,
 nonconformance:row.nc_id?{id:row.nc_id,number:row.nc_number,disposition:row.nc_disposition,work_order:{id:row.work_order_id,number:row.work_order_number},
  part_no:row.part_no,part_name:row.part_name??null,step_no:row.step_no,machine:row.machine_code?{code:row.machine_code,name:row.machine_name}:null}:null,
 lot:row.lot_id?{id:row.lot_id,gkk_number:row.gkk_number,lot_no:row.lot_no,item_code:row.item_code,item_name:row.item_name}:null,
 cost:row.unit_cost!==null&&row.unit_cost!==undefined?{unit_cost:trimDecimal(row.unit_cost),currency:row.currency,source:row.cost_source,total:costTotal(row.quantity,row.unit_cost)}:null,
 quarantine:row.quarantined_at?{location:row.quarantine_location,at:iso(row.quarantined_at),by:row.quarantined_by_name??null,staff:row.quarantined_by_staff}:null,
 destruction:row.destroyed_at?{on:row.destroyed_on,method:row.destruction_method,note:row.destruction_note??null,at:iso(row.destroyed_at),by:row.destroyed_by_name??null,staff:row.destroyed_by_staff}:null,
 created_by:row.created_by_name??null,created_at:iso(row.created_at)});
const SALE_COLUMNS=`x.id::text AS id,x.number,x.sold_on::text AS sold_on,x.buyer,x.material,x.form,x.weight_kg::text AS weight_kg,x.amount::text AS amount,x.currency,x.document_no,x.note,
 x.status,x.version,x.created_at,cu.full_name AS created_by_name,x.cancelled_at,x.cancel_reason,ku.full_name AS cancelled_by_name`;
const SALE_FROM=`quality.scrap_sales x LEFT JOIN system.users cu ON cu.id=x.created_by LEFT JOIN system.users ku ON ku.id=x.cancelled_by`;
const presentSale=row=>({id:row.id,number:row.number,sold_on:row.sold_on,buyer:row.buyer,material:row.material,form:row.form,weight_kg:trimDecimal(row.weight_kg),
 amount:row.amount===null?null:{value:row.amount,currency:row.currency},document_no:row.document_no??null,note:row.note??null,status:row.status,version:row.version,
 created_by:row.created_by_name??null,created_at:iso(row.created_at),cancelled:row.cancelled_at?{at:iso(row.cancelled_at),by:row.cancelled_by_name??null,reason:row.cancel_reason}:null});

const select=(t,sql,replacements={})=>t.sequelize.query(sql,{replacements,transaction:t,type:QueryTypes.SELECT});
async function newNumber(t,kind,format,actorId) {
 const [{year}]=await select(t,`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`);
 return format(year,await nextNumber(t,{kind,year,actorId}));
}
// İş emrine çıkılan malzemenin parça başı maliyeti (satın alma fiyatından): bütün hareketlerin fiyatı biliniyor ve tek para birimiyse; değilse null.
async function workOrderMaterialCost(t,workOrderId) {
 const [row]=await select(t,`SELECT count(*)::int AS moves,count(*) FILTER (WHERE pol.unit_price IS NULL)::int AS unpriced,count(DISTINCT po.currency)::int AS currencies,
   min(po.currency) AS currency,round(COALESCE(sum(-m.quantity*pol.unit_price),0)/max(w.quantity),4)::text AS unit_cost
  FROM stock.movements m JOIN stock.lots l ON l.id=m.lot_id JOIN production.work_orders w ON w.id=m.work_order_id
  LEFT JOIN purchasing.order_lines pol ON pol.id=l.purchase_order_line_id LEFT JOIN purchasing.orders po ON po.id=pol.order_id
  WHERE m.work_order_id=CAST(:id AS bigint) AND m.kind IN ('issue','return')`,{id:workOrderId});
 if(!row.moves || row.unpriced || row.currencies!==1 || units(row.unit_cost)<=0n) return null;
 return {unitCost:row.unit_cost,currency:row.currency,source:'work_order_material'};
}
async function lotPurchaseCost(t,lotId) {
 const [row]=await select(t,`SELECT pol.unit_price::text AS unit_cost,po.currency FROM stock.lots l JOIN purchasing.order_lines pol ON pol.id=l.purchase_order_line_id
  JOIN purchasing.orders po ON po.id=pol.order_id WHERE l.id=CAST(:id AS bigint) AND pol.unit_price IS NOT NULL`,{id:lotId});
 return row?{unitCost:row.unit_cost,currency:row.currency,source:'purchase_price'}:null;
}
async function insertRecord(t,{number,source,ncId=null,lotId=null,movementId=null,quantity,reasonId,description,cost,actorId}) {
 const [row]=await select(t,`INSERT INTO quality.scrap_records(created_by,updated_by,number,source,nonconformance_id,lot_id,movement_id,quantity,reason_id,description,unit_cost,currency,cost_source)
  VALUES(:actorId,:actorId,:number,:source,CAST(:ncId AS bigint),CAST(:lotId AS bigint),CAST(:movementId AS bigint),CAST(:quantity AS numeric),CAST(:reasonId AS bigint),:description,
  CAST(:unitCost AS numeric),:currency,:costSource) RETURNING id::text AS id`,
  {actorId,number,source,ncId,lotId,movementId,quantity,reasonId,description,unitCost:cost?.unitCost??null,currency:cost?.currency??null,costSource:cost?.source??null});
 return row.id;
}
// UYG raporundan hurda kaydı (çağıranın transaction'ında; nonconformances.decide / closeRework). Rapora ikinci kayıt açılmaz (kısmi tekil indeks).
export async function scrapFromNonconformance(t,{ncId,quantity,reasonId=null,actorId,requestId}) {
 requireTransaction(t);
 const [nc]=await select(t,`SELECT n.number,n.work_order_id::text AS work_order_id FROM quality.nonconformances n WHERE n.id=CAST(:id AS bigint)`,{id:ncId});
 const cost=await workOrderMaterialCost(t,nc.work_order_id);
 const number=await newNumber(t,'quality.scrap',formatScrapNumber,actorId);
 const id=await insertRecord(t,{number,source:'nonconformance',ncId,quantity,reasonId,description:null,cost,actorId});
 await appendAudit(t,{entityType:'quality.scrap_records',entityId:id,actorId,requestId,action:'quality.scrap.created',
  after:{number,source:'nonconformance',nonconformance_number:nc.number,quantity,reason_id:reasonId,unit_cost:cost?.unitCost??null,currency:cost?.currency??null,cost_source:cost?.source??null}});
 return {id,number};
}

// Partiden hurda (çağıranın transaction'ında, parti kilitliyken; bakiye denetimi çağırandadır): 'scrap' hareketi stoktan düşer, hurda kaydı açılır.
// Kullananlar: stoktan elle hurda ve sahte çıkan malzeme (suspect-material.js).
export async function scrapLot(t,context,{lot,balance,quantity,reasonId=null,description}) {
 requireTransaction(t);
 const actorId=context.actor.id, requestId=context.requestId, number=await newNumber(t,'quality.scrap',formatScrapNumber,actorId);
 const [{id:movementId}]=await select(t,`INSERT INTO stock.movements(created_by,lot_id,item_id,kind,quantity,reason) VALUES(:actorId,CAST(:lotId AS bigint),CAST(:itemId AS bigint),'scrap',
  CAST(:quantity AS numeric),:reason) RETURNING id::text AS id`,{actorId,lotId:lot.id,itemId:lot.item_id,quantity:'-'+quantity,reason:`Hurda ${number}: ${description}`.slice(0,1000)});
 await select(t,`UPDATE stock.lots SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:lot.id,actorId});
 const cost=await lotPurchaseCost(t,lot.id);
 const id=await insertRecord(t,{number,source:'stock',lotId:lot.id,movementId,quantity,reasonId,description,cost,actorId});
 await appendAudit(t,{entityType:'quality.scrap_records',entityId:id,actorId,requestId,action:'quality.scrap.created',after:{number,source:'stock',lot_id:lot.id,gkk_number:lot.gkk_number,quantity,
  reason_id:reasonId,description,unit_cost:cost?.unitCost??null,currency:cost?.currency??null,cost_source:cost?.source??null}});
 await appendAudit(t,{entityType:'stock.lots',entityId:lot.id,actorId,requestId,action:'stock.lot.scrapped',reason:description,before:{balance:trimDecimal(balance)},
  after:{balance:unitsText(units(balance)-units(quantity)),quantity:'-'+quantity,scrap_number:number,gkk_number:lot.gkk_number,lot_no:lot.lot_no}});
 return {id,number};
}

export function createScrap(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.scrap_records',actorId:context.actor.id,requestId:context.requestId,...entry});
 const detail=async(t,id)=>{const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.id=CAST(:id AS bigint)`,{id},t);return row?present(row):null;};
 // Komut yanıtı kısa (idempotency kaydı 64 KB).
 const result=async(t,id,status=200)=>{
  const [row]=await query(`SELECT id::text AS id,number,status,version FROM quality.scrap_records WHERE id=CAST(:id AS bigint)`,{id},t);
  return {status,body:{item:row}};
 };
 async function locked(t,id,version) {
  const [row]=await write(`SELECT id::text AS id,number,status,version,quantity::text AS quantity,unit_cost::text AS unit_cost,currency,cost_source,created_at::text AS created_at,
   (created_at AT TIME ZONE 'Europe/Istanbul')::date::text AS created_on FROM quality.scrap_records WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  return row;
 }
 async function activeStaff(t,id) {
  const [row]=await query(`SELECT id::text AS id,full_name FROM system.staff WHERE id=CAST(:id AS bigint) AND active`,{id},t);
  if(!row) throw new HttpError(422,'STAFF_NOT_ACTIVE');
  return row;
 }
 const bump=(t,id,actorId,set,values={})=>write(`UPDATE quality.scrap_records SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id,actorId,...values},t);
 const currentMonth=async t=>(await query(`SELECT to_char(now() AT TIME ZONE 'Europe/Istanbul','YYYY-MM') AS m`,{},t))[0].m;
 // Gruplu rapor satırı: kayıt, adet, para birimine göre maliyet, maliyeti bilinmeyen kayıt.
 const GROUP=`count(*)::int AS count,sum(quantity)::text AS quantity,count(*) FILTER (WHERE unit_cost IS NULL)::int AS unknown_cost,
  round(sum(quantity*unit_cost) FILTER (WHERE currency='TRY'),2)::text AS try,round(sum(quantity*unit_cost) FILTER (WHERE currency='USD'),2)::text AS usd,
  round(sum(quantity*unit_cost) FILTER (WHERE currency='EUR'),2)::text AS eur`;
 const presentGroup=row=>({count:row.count,quantity:trimDecimal(row.quantity??'0'),unknown_cost:row.unknown_cost,
  costs:Object.fromEntries([['TRY',row.try],['USD',row.usd],['EUR',row.eur]].filter(([,v])=>v!==null&&v!==undefined))});
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status==='open') where.push(`s.status IN ('segregated','quarantined')`);
   else if(filter.status!=='all'){where.push('s.status=:status');values.status=filter.status;}
   if(filter.source){where.push('s.source=:source');values.source=filter.source;}
   if(filter.q){where.push(`(s.number ILIKE :q ESCAPE '\\' OR n.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR ol.part_no ILIKE :q ESCAPE '\\'
    OR lt.gkk_number ILIKE :q ESCAPE '\\' OR i.code ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY (s.status<>'destroyed') DESC,s.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {const value=recordId(id);return {item:found(await transaction(t=>detail(t,value)))};},
  // Seçenekler: etkin hurda nedenleri ve personel.
  options:()=>transaction(async t=>({
   reasons:await query(`SELECT id::text AS id,code,name FROM system.scrap_reasons WHERE active ORDER BY code`,{},t),
   staff:await query(`SELECT s.id::text AS id,s.full_name,jt.name AS job_title FROM system.staff s LEFT JOIN system.job_titles jt ON jt.id=s.job_title_id WHERE s.active ORDER BY s.full_name,s.id LIMIT 500`,{},t)})),
  // Hurdaya ayrılabilecek partiler (bakiyesi olan; arama: GKK, lot, stok kodu / adı).
  async lots(rawQuery={}) {
   onlyQuery(rawQuery,['q']);
   const q=searchText(rawQuery.q);
   return transaction(async t=>({items:(await query(`SELECT l.id::text AS id,l.gkk_number,l.lot_no,l.status,i.code AS item_code,i.name AS item_name,b.balance::text AS balance
    FROM stock.lots l JOIN stock.items i ON i.id=l.item_id JOIN LATERAL (SELECT COALESCE(sum(m.quantity),0) AS balance FROM stock.movements m WHERE m.lot_id=l.id) b ON true
    WHERE b.balance>0 ${q?`AND (l.gkk_number ILIKE :q ESCAPE '\\' OR l.lot_no ILIKE :q ESCAPE '\\' OR i.code ILIKE :q ESCAPE '\\' OR i.name ILIKE :q ESCAPE '\\')`:''}
    ORDER BY l.id DESC LIMIT 50`,{q:q?likePattern(q):null},t)).map(r=>({...r,balance:trimDecimal(r.balance)}))}));
  },
  // Stok partisinden hurda: parti kilitlenir, bakiye ve (serbest partide) tahsis aşılmaz; 'scrap' hareketi stoktan düşer. Maliyet satın alma fiyatından.
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.scrap.create',parts:{body:input}},async t=>{
    await activeReference(t,'system.scrap_reasons',input.reasonId,'INVALID_REASON_CODE');
    const [lot]=await write(`SELECT l.id::text AS id,l.item_id::text AS item_id,l.status,l.gkk_number,l.lot_no FROM stock.lots l WHERE l.id=CAST(:id AS bigint) FOR UPDATE`,{id:input.lotId},t);
    if(!lot) throw new HttpError(422,'INVALID_LOT');
    // Bakiye = hareket toplamı; tahsis = zimmet + etkin rezervasyon kalanı (stok modülüyle aynı tanım).
    const [stock]=await query(`SELECT COALESCE((SELECT sum(m.quantity) FROM stock.movements m WHERE m.lot_id=CAST(:id AS bigint)),0)::text AS balance,
     (COALESCE((SELECT sum(z.quantity) FROM stock.tool_loan_lines z JOIN stock.tool_loans h ON h.id=z.loan_id WHERE h.status='issued' AND z.lot_id=CAST(:id AS bigint)),0)
      +COALESCE((SELECT sum(r.quantity-r.issued_quantity) FROM stock.reservations r JOIN production.work_orders rw ON rw.id=r.work_order_id
       WHERE r.lot_id=CAST(:id AS bigint) AND r.status='active' AND rw.status NOT IN ('cancelled','completed')),0))::text AS reserved`,{id:lot.id},t);
    const after=units(stock.balance)-units(input.quantity);
    if(after<0n) throw new HttpError(409,'INSUFFICIENT_STOCK');
    if(lot.status==='released' && after<units(stock.reserved)) throw new HttpError(409,'STOCK_RESERVED');
    const {id}=await scrapLot(t,context,{lot,balance:stock.balance,quantity:input.quantity,reasonId:input.reasonId,description:input.description});
    return result(t,id,201);
   });
  },
  // Hurda alanına alındı: yer ve kişi (etkin personel).
  async quarantine(context,id,body) {
   const targetId=recordId(id), input=quarantineInput(body);
   return runCommand(transaction,context,{name:'quality.scrap.quarantine',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(row.status!=='segregated') throw new HttpError(409,'SCRAP_NOT_SEGREGATED');
    const staff=await activeStaff(t,input.staffId);
    await bump(t,targetId,context.actor.id,`status='quarantined',quarantine_location=:location,quarantined_at=now(),quarantined_by=:actorId,quarantined_by_staff_id=CAST(:staffId AS bigint),`,
     {location:input.location,staffId:staff.id});
    await audit(t,context,{action:'quality.scrap.quarantined',entityId:targetId,before:{status:'segregated'},
     after:{number:row.number,status:'quarantined',location:input.location,staff_id:staff.id,staff_name:staff.full_name}});
    return result(t,targetId);
   });
  },
  // İmha: hurda alanındaki kayıt; gün bugünden ileri ve kayıttan önce olamaz; yöntem ve kişi; 'diğer' yöntem not ister.
  async destroy(context,id,body) {
   const targetId=recordId(id), input=destroyInput(body);
   return runCommand(transaction,context,{name:'quality.scrap.destroy',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(row.status!=='quarantined') throw new HttpError(409,'SCRAP_NOT_QUARANTINED');
    const [{future}]=await query(`SELECT CAST(:on AS date)>${TODAY} AS future`,{on:input.destroyedOn},t);
    if(future) throw new HttpError(422,'DESTROYED_IN_FUTURE');
    if(input.destroyedOn<row.created_on) throw new HttpError(422,'DESTROYED_BEFORE_SCRAP');
    const staff=await activeStaff(t,input.staffId);
    await bump(t,targetId,context.actor.id,`status='destroyed',destroyed_on=CAST(:on AS date),destruction_method=:method,destruction_note=:note,destroyed_at=now(),destroyed_by=:actorId,
     destroyed_by_staff_id=CAST(:staffId AS bigint),`,{on:input.destroyedOn,method:input.method,note:input.note,staffId:staff.id});
    await audit(t,context,{action:'quality.scrap.destroyed',entityId:targetId,before:{status:'quarantined'},
     after:{number:row.number,status:'destroyed',destroyed_on:input.destroyedOn,method:input.method,note:input.note,staff_id:staff.id,staff_name:staff.full_name}});
    return result(t,targetId);
   });
  },
  // Birim maliyeti elle girme / düzeltme (her durumda).
  async setCost(context,id,body) {
   const targetId=recordId(id), input=costInput(body);
   return runCommand(transaction,context,{name:'quality.scrap.set-cost',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    await bump(t,targetId,context.actor.id,`unit_cost=CAST(:unitCost AS numeric),currency=:currency,cost_source='manual',`,{unitCost:input.unitCost,currency:input.currency});
    await audit(t,context,{action:'quality.scrap.cost-set',entityId:targetId,before:{unit_cost:row.unit_cost,currency:row.currency,cost_source:row.cost_source},
     after:{number:row.number,unit_cost:input.unitCost,currency:input.currency,cost_source:'manual'}});
    return result(t,targetId);
   });
  },
  // Aylık rapor: kayıt günü (İstanbul) aralıkta; ay, neden, tezgâh, parça / stok kalemi, kaynak; satışlar ay ve metal.
  async report(rawQuery) {
   return transaction(async t=>{
    const range=reportQuery(rawQuery,await currentMonth(t)), values={from:range.from,to:range.to};
    const BASE=`WITH r AS (SELECT s.quantity,s.unit_cost,s.currency,s.source,to_char(s.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM') AS month,
      sr.id::text AS reason_id,sr.name AS reason_name,mc.id::text AS machine_id,mc.code AS machine_code,
      CASE WHEN s.source='nonconformance' THEN 'part:'||ol.part_no ELSE 'item:'||i.code END AS part_key,COALESCE(ol.part_no,i.code) AS part_code,COALESCE(ol.description,i.name) AS part_name
     FROM ${FROM} WHERE to_char(s.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM') BETWEEN :from AND :to)`;
    const group=(key,extra,order)=>query(`${BASE} SELECT ${key},${GROUP} FROM r GROUP BY ${extra} ORDER BY ${order}`,values,t);
    const months=new Map((await group('month','month','month')).map(r=>[r.month,presentGroup(r)]));
    const empty={count:0,quantity:'0',unknown_cost:0,costs:{}};
    const sales=await query(`SELECT to_char(sold_on,'YYYY-MM') AS month,material,count(*)::int AS count,sum(weight_kg)::text AS weight_kg,
      round(sum(amount) FILTER (WHERE currency='TRY'),2)::text AS try,round(sum(amount) FILTER (WHERE currency='USD'),2)::text AS usd,round(sum(amount) FILTER (WHERE currency='EUR'),2)::text AS eur
     FROM quality.scrap_sales WHERE status='recorded' AND to_char(sold_on,'YYYY-MM') BETWEEN :from AND :to GROUP BY GROUPING SETS ((to_char(sold_on,'YYYY-MM')),(material),()) ORDER BY 1 NULLS LAST,2 NULLS LAST`,values,t);
    const presentSales=r=>({count:r.count,weight_kg:trimDecimal(r.weight_kg),amounts:Object.fromEntries([['TRY',r.try],['USD',r.usd],['EUR',r.eur]].filter(([,v])=>v!==null))});
    const totalRow=(await query(`${BASE} SELECT ${GROUP} FROM r`,values,t))[0];
    return {report:{from:range.from,to:range.to,total:presentGroup(totalRow),
     by_month:range.months.map(m=>({month:m,...(months.get(m)??empty)})),
     by_source:(await group('source','source','source')).map(r=>({source:r.source,...presentGroup(r)})),
     by_reason:(await group('reason_id,reason_name','reason_id,reason_name','sum(quantity) DESC,reason_name NULLS LAST')).map(r=>({reason:r.reason_id?{id:r.reason_id,name:r.reason_name}:null,...presentGroup(r)})),
     by_machine:(await query(`${BASE} SELECT machine_id,machine_code,${GROUP} FROM r WHERE source='nonconformance' GROUP BY machine_id,machine_code ORDER BY sum(quantity) DESC,machine_code NULLS LAST`,values,t))
      .map(r=>({machine:r.machine_id?{id:r.machine_id,code:r.machine_code}:null,...presentGroup(r)})),
     by_part:(await query(`${BASE} SELECT part_key,source,part_code,part_name,${GROUP} FROM r GROUP BY part_key,source,part_code,part_name ORDER BY sum(quantity) DESC,part_code LIMIT 20`,values,t))
      .map(r=>({kind:r.source==='nonconformance'?'part':'stock_item',code:r.part_code,name:r.part_name??null,...presentGroup(r)})),
     sales:{total:sales.filter(r=>r.month===null&&r.material===null).map(presentSales)[0]??{count:0,weight_kg:'0',amounts:{}},
      by_month:range.months.map(m=>{const r=sales.find(x=>x.month===m&&x.material===null);return {month:m,...(r?presentSales(r):{count:0,weight_kg:'0',amounts:{}})};}),
      by_material:sales.filter(r=>r.month===null&&r.material!==null).map(r=>({material:r.material,...presentSales(r)}))}}};
   });
  },
  // --- Hurda satışı ---
  async sales(rawQuery) {
   const filter=salesQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status!=='all'){where.push('x.status=:status');values.status=filter.status;}
   if(filter.q){where.push(`(x.number ILIKE :q ESCAPE '\\' OR x.buyer ILIKE :q ESCAPE '\\' OR x.document_no ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${SALE_COLUMNS} FROM ${SALE_FROM} ${sql} ORDER BY x.sold_on DESC,x.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${SALE_FROM} ${sql}`,values,t);
    return {items:rows.map(presentSale),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async createSale(context,body) {
   const input=saleInput(body);
   return runCommand(transaction,context,{name:'quality.scrap-sales.create',parts:{body:input}},async t=>{
    const [{future}]=await query(`SELECT CAST(:on AS date)>${TODAY} AS future`,{on:input.soldOn},t);
    if(future) throw new HttpError(422,'SOLD_IN_FUTURE');
    const number=await newNumber(t,'quality.scrap_sale',formatScrapSaleNumber,context.actor.id);
    const [{id}]=await write(`INSERT INTO quality.scrap_sales(created_by,updated_by,number,sold_on,buyer,material,form,weight_kg,amount,currency,document_no,note)
     VALUES(:actorId,:actorId,:number,CAST(:soldOn AS date),:buyer,:material,:form,CAST(:weight AS numeric),CAST(:amount AS numeric),:currency,:documentNo,:note) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,soldOn:input.soldOn,buyer:input.buyer,material:input.material,form:input.form,weight:input.weightKg,amount:input.amount,currency:input.currency,
      documentNo:input.documentNo,note:input.note},t);
    await appendAudit(t,{entityType:'quality.scrap_sales',entityId:id,actorId:context.actor.id,requestId:context.requestId,action:'quality.scrap-sale.created',
     after:{number,sold_on:input.soldOn,buyer:input.buyer,material:input.material,form:input.form,weight_kg:input.weightKg,amount:input.amount,currency:input.currency,document_no:input.documentNo}});
    return {status:201,body:{item:{id,number,status:'recorded',version:0}}};
   });
  },
  async cancelSale(context,id,body) {
   const targetId=recordId(id), input=saleCancelInput(body);
   return runCommand(transaction,context,{name:'quality.scrap-sales.cancel',parts:{id:targetId,body:input}},async t=>{
    const [row]=await write(`SELECT id::text AS id,number,status,version FROM quality.scrap_sales WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:targetId},t);
    if(!row) throw new HttpError(404,'NOT_FOUND');
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='recorded') throw new HttpError(409,'SALE_CANCELLED');
    const [next]=await write(`UPDATE quality.scrap_sales SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id::text AS id,number,status,version`,{id:targetId,actorId:context.actor.id,reason:input.reason},t);
    await appendAudit(t,{entityType:'quality.scrap_sales',entityId:targetId,actorId:context.actor.id,requestId:context.requestId,action:'quality.scrap-sale.cancelled',reason:input.reason,
     before:{status:'recorded'},after:{number:row.number,status:'cancelled'}});
    return {status:200,body:{item:next}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / hurda doğrulama + veri erişimi + komutlar (K-125). Hurda kaydı UYG hurda kararında ve yeniden işlemde kabul edilmeyen adette
 * (scrapFromNonconformance; nonconformances.js çağırır) kendiliğinden, stok partisinden elle açılır (parti kilitli, bakiye / tahsis aşılmaz, 'scrap' hareketi).
 * Akış: hurdaya ayrıldı → hurda alanında (yer, kişi) → imha edildi (gün, yöntem, kişi). Maliyet: parti satın alma fiyatı ya da iş emrine çıkılan malzemenin parça başı
 * maliyeti (fiyatlar tam ve tek para birimiyse), yoksa boş; elle girilebilir. Hurda satışı kilo ile; iptal gerekçeli. Rapor aylık, nedene / tezgâha / parçaya göre.
 * Her komut Idempotency-Key + audit ile tek transaction'dadır; komut yanıtı kısadır.
 */
