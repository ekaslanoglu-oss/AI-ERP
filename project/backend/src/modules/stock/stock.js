// Ham SQL sonuç tipi.
import {toolService} from './tools.js';
import { documentService } from './documents.js';
import { QueryTypes } from 'sequelize';
// Ortak biçim ve kesin ondalık yardımcıları (NUMERIC(18,4) metin ↔ 1/10000 birim BigInt).
import { iso,units,unitsText,trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,booleanValue,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Teslim alan personel + PIN (K-103).
import { receiverInput,verifyReceiver,presentReceiver } from './receiver.js';
// Sistem stok türleri ve lot durumları (K-079, K-080). Türler K-109'dan beri stock.item_kinds tablosundadır; depo yeni tür ekler (ad, ön ek, kullanım).
// Bu dördü migration'ın eklediği silinemeyen sistem türleridir (iş emri planı hammaddeyi ve takımları kullanım alanından bulur).
export const ITEM_KINDS=Object.freeze(['raw_material','cutting_tool','holder','consumable']);
export const ITEM_KIND_USAGES=Object.freeze(['raw_material','tool','other']);
// Otomatik stok kartı kodu: türün ön eki + sıra (HM-0001). Sistem türlerinin ön ekleri; yeni türün ön eki tablodadır.
export const ITEM_CODE_PREFIXES=Object.freeze({raw_material:'HM',cutting_tool:'KT',holder:'TT',consumable:'SM'});
export const formatItemCode=(prefix,value)=>`${ITEM_CODE_PREFIXES[prefix]??prefix}-${String(value).padStart(4,'0')}`;
const KIND_KEY=/^[a-z][a-z_]{1,39}$/;
// held: kalite blokajı (K-121); serbest değildir, çıkış / ayırma yapılmaz.
export const LOT_STATUSES=Object.freeze(['quarantine','released','rejected','held']);
// Hareket defteri olay türleri (K-103).
export const LEDGER_KINDS=Object.freeze(['item_created','receipt','gkk_released','gkk_rejected','reserved','reservation_released','issue','return','adjustment',
 'transfer_out','transfer_in','scrap','semi_stored','semi_issued','finished_stored','finished_issued','finished_rejected','finished_cancelled','calibration']);
// Her kaynak aynı sütunları verir: at, kind, ref_id, item_id, item_code, item_name, reference (GKK / fiş / lot), quantity (işaretli), work_order_id,
// work_order_number, actor_id (işlemi yapan hesap), counterpart (teslim alan / tedarikçi / karar veren personel), detail.
const LEDGER_SQL=`
 SELECT i.created_at AS at,'item_created' AS kind,i.id AS ref_id,i.id AS item_id,i.code AS item_code,i.name AS item_name,NULL::text AS reference,NULL::numeric AS quantity,
  NULL::bigint AS work_order_id,NULL::text AS work_order_number,i.created_by AS actor_id,NULL::text AS counterpart,concat_ws(' · ',i.material_grade,i.dimensions) AS detail
 FROM stock.items i
 UNION ALL
 SELECT m.created_at,m.kind,m.id,m.item_id,i.code,i.name,
  CASE WHEN m.kind IN ('issue','return') THEN concat_ws(' · ',x.number,l.gkk_number) ELSE concat_ws(' · ',l.gkk_number,'lot '||l.lot_no) END,
  m.quantity,m.work_order_id,w.number,m.created_by,
  CASE WHEN m.kind='issue' THEN x.received_by WHEN m.kind='receipt' THEN concat_ws(' · ',s.code,sp.legal_name) END,
  CASE WHEN m.kind='receipt' THEN concat_ws(' · ',CASE WHEN l.waybill_no IS NOT NULL THEN 'İrs. '||l.waybill_no END,po.number,pr.number) ELSE m.reason END
 FROM stock.movements m JOIN stock.items i ON i.id=m.item_id JOIN stock.lots l ON l.id=m.lot_id LEFT JOIN stock.issues x ON x.id=m.issue_id
  LEFT JOIN production.work_orders w ON w.id=m.work_order_id LEFT JOIN purchasing.suppliers s ON s.id=l.supplier_id LEFT JOIN accounting.parties sp ON sp.id=s.party_id
  LEFT JOIN purchasing.order_lines pol ON pol.id=l.purchase_order_line_id LEFT JOIN purchasing.orders po ON po.id=pol.order_id LEFT JOIN purchasing.requests pr ON pr.id=l.purchase_request_id
 UNION ALL
 SELECT l.decided_at,CASE WHEN l.status='rejected' AND NOT EXISTS(SELECT 1 FROM quality.quality_holds h WHERE h.lot_id=l.id AND h.status='rejected') THEN 'gkk_rejected' ELSE 'gkk_released' END,l.id,l.item_id,i.code,i.name,concat_ws(' · ',l.gkk_number,'lot '||l.lot_no),
  l.received_quantity,NULL,NULL,l.decided_by,ds.full_name,concat_ws(' · ',CASE WHEN l.certificate_no IS NOT NULL THEN 'Sertifika '||l.certificate_no END,l.decision_note)
 FROM stock.lots l JOIN stock.items i ON i.id=l.item_id LEFT JOIN system.staff ds ON ds.id=l.decided_by_staff_id WHERE l.decided_at IS NOT NULL
 UNION ALL
 SELECT r.created_at,'reserved',r.id,l.item_id,i.code,i.name,concat_ws(' · ',l.gkk_number,'lot '||l.lot_no),r.quantity,r.work_order_id,w.number,r.created_by,NULL,r.notes
 FROM stock.reservations r JOIN stock.lots l ON l.id=r.lot_id JOIN stock.items i ON i.id=l.item_id JOIN production.work_orders w ON w.id=r.work_order_id
 UNION ALL
 SELECT r.released_at,'reservation_released',r.id,l.item_id,i.code,i.name,concat_ws(' · ',l.gkk_number,'lot '||l.lot_no),r.quantity-r.issued_quantity,r.work_order_id,w.number,
  r.updated_by,NULL,r.release_reason
 FROM stock.reservations r JOIN stock.lots l ON l.id=r.lot_id JOIN stock.items i ON i.id=l.item_id JOIN production.work_orders w ON w.id=r.work_order_id WHERE r.released_at IS NOT NULL
 UNION ALL
 SELECT y.created_at,'semi_stored',y.id,NULL,ol.part_no,'Yarı mamul',concat_ws(' · ',er.number,CASE WHEN lc.code IS NOT NULL THEN 'raf '||lc.code END),y.quantity,y.work_order_id,w.number,
  y.created_by,NULL,y.notes
 FROM stock.wip_lots y JOIN external.receipts er ON er.id=y.receipt_id JOIN production.work_orders w ON w.id=y.work_order_id JOIN sales.order_lines ol ON ol.id=w.order_line_id
  LEFT JOIN stock.locations lc ON lc.id=y.location_id WHERE NOT y.legacy
 UNION ALL
 SELECT f.created_at,'finished_stored',f.id,NULL,fl.part_no,'Bitmiş ürün',concat_ws(' · ',f.number,'raf '||flc.code),f.quantity,f.work_order_id,fw.number,f.created_by,NULL,f.notes
 FROM stock.finished_lots f JOIN production.work_orders fw ON fw.id=f.work_order_id JOIN sales.order_lines fl ON fl.id=fw.order_line_id JOIN stock.locations flc ON flc.id=f.location_id
 UNION ALL
 SELECT f.cancelled_at,'finished_cancelled',f.id,NULL,fl.part_no,'Bitmiş ürün',f.number,-f.quantity,f.work_order_id,fw.number,f.cancelled_by,NULL,f.cancel_reason
 FROM stock.finished_lots f JOIN production.work_orders fw ON fw.id=f.work_order_id JOIN sales.order_lines fl ON fl.id=fw.order_line_id WHERE f.cancelled_at IS NOT NULL
 UNION ALL
 SELECT q.decided_at,CASE WHEN q.status='approved' THEN 'finished_issued' ELSE 'finished_rejected' END,q.id,NULL,fl.part_no,'Bitmiş ürün',f.number,-COALESCE(q.defective_quantity,q.quantity),q.work_order_id,fw.number,
  q.decided_by,NULL,q.decision_note
 FROM stock.finished_requests q JOIN stock.finished_lots f ON f.id=q.lot_id JOIN production.work_orders fw ON fw.id=q.work_order_id JOIN sales.order_lines fl ON fl.id=fw.order_line_id
 WHERE q.status='approved' OR q.defective_quantity IS NOT NULL
 UNION ALL
 SELECT x.created_at,'semi_issued',x.id,NULL,ol.part_no,'Yarı mamul',er.number,-x.quantity,x.work_order_id,w.number,x.created_by,x.received_by,x.notes
 FROM stock.wip_issues x JOIN stock.wip_lots y ON y.id=x.wip_lot_id JOIN external.receipts er ON er.id=y.receipt_id JOIN production.work_orders w ON w.id=x.work_order_id
  JOIN sales.order_lines ol ON ol.id=w.order_line_id
 UNION ALL
 SELECT c.created_at,'calibration',c.id,NULL,n.code,n.name,c.certificate_no,NULL,NULL,NULL,c.created_by,c.performed_by,
  concat_ws(' · ',CASE c.result WHEN 'pass' THEN 'Uygun' ELSE 'Uygun değil' END,'geçerlilik '||to_char(c.valid_until,'DD.MM.YYYY'),c.notes)
 FROM stock.calibrations c JOIN stock.instruments n ON n.id=c.instrument_id`;
const presentLedger=row=>({kind:row.kind,at:iso(row.at),id:row.kind+':'+row.ref_id,item:row.item_code?{id:row.item_id??null,code:row.item_code,name:row.item_name}:null,
 reference:row.reference||null,quantity:row.quantity===null||row.quantity===undefined?null:trimDecimal(row.quantity),
 work_order:row.work_order_number?{id:row.work_order_id,number:row.work_order_number}:null,actor:row.actor_name??null,counterpart:row.counterpart||null,detail:row.detail||null});
// GKK numarası dış proses dönüşleriyle ortak sayaçtır (takip tablosundaki "GKK no" tek seriden gelir).
export const formatGkkNumber=(year,value)=>`GKK-${year}-${String(value).padStart(4,'0')}`;
export const formatIssueNumber=(year,value)=>`MCF-${year}-${String(value).padStart(4,'0')}`;
const CODE=/^[A-Z0-9][A-Z0-9./_-]{0,39}$/;
// --- Girdi doğrulayıcıları ---
export function quantityValue(value,code,{positive=true,signed=false}={}) {
 if(typeof value!=='string') throw bad(code);
 const text=value.trim(), negative=signed&&text.startsWith('-'), body=negative?text.slice(1):text;
 if(!/^[0-9]{1,14}(\.[0-9]{1,4})?$/.test(body)) throw bad(code);
 const [whole,fraction='']=body.split('.'), normalized=String(BigInt(whole))+(fraction?'.'+fraction:'');
 if((positive||signed) && !/[1-9]/.test(normalized)) throw bad(code);
 return (negative?'-':'')+normalized;
}
export function dateValue(value,code) {
 if(typeof value!=='string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) throw bad(code);
 const [year,month,day]=value.split('-').map(Number), date=new Date(Date.UTC(year,month-1,day));
 if(year<2000 || year>2999 || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) throw bad(code);
 return value;
}
const reasonValue=value=>{if(value===undefined||value===null||(typeof value==='string'&&!value.trim())) throw bad('REASON_REQUIRED');return requiredText(value,1000,'INVALID_REASON');};
const codeValue=value=>{const text=typeof value==='string'?value.trim().toLocaleUpperCase('tr-TR'):value;if(typeof text!=='string'||!CODE.test(text)) throw bad('INVALID_ITEM_CODE');return text;};
const optionalQuantity=(value,code)=>value===undefined||value===null||value===''?null:quantityValue(value,code,{positive:false});
export function itemInput(body,{update=false}={}) {
 plainBody(body,update?['version','name','material_grade','dimensions','min_quantity','notes','active']:['code','name','kind','material_grade','dimensions','min_quantity','notes']);
 // Tür anahtarı biçimi burada; türün var ve etkin olduğu kayıtta denetlenir (stock.item_kinds).
 if(!update && (typeof body.kind!=='string' || !KIND_KEY.test(body.kind))) throw bad('INVALID_ITEM_KIND');
 // Kod boş bırakılırsa kayıtta türün ön ekinden üretilir; elle verilen kod eskisi gibi denetlenir.
 const code=update||body.code===undefined||body.code===null||(typeof body.code==='string'&&!body.code.trim())?null:codeValue(body.code);
 const input={...(update?{version:versionValue(body.version)}:{code,kind:body.kind}),name:requiredText(body.name,160,'INVALID_NAME'),
  materialGrade:optionalText(body.material_grade,100,'INVALID_MATERIAL'),dimensions:optionalText(body.dimensions,100,'INVALID_DIMENSIONS'),
  minQuantity:optionalQuantity(body.min_quantity,'INVALID_QUANTITY'),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
 if(update) input.active=body.active===undefined?true:booleanValue(body.active,'INVALID_ACTIVE');
 return input;
}
// Mal kabul (K-080): lot / heat no, sertifika no, tedarikçi, irsaliye, adet, raf. Lot karantinada başlar.
export function receiveInput(body) {
 plainBody(body,['item_id','lot_no','heat_no','certificate_no','supplier_id','waybill_no','received_on','quantity','location_id','notes','purchase_request_id','purchase_order_line_id']);
 return {itemId:bodyId(body.item_id,'INVALID_ITEM'),lotNo:requiredText(body.lot_no,80,'INVALID_LOT_NO'),heatNo:optionalText(body.heat_no,80,'INVALID_HEAT_NO'),
  certificateNo:optionalText(body.certificate_no,100,'INVALID_CERTIFICATE'),supplierId:body.supplier_id===undefined||body.supplier_id===null||body.supplier_id===''?null:bodyId(body.supplier_id,'INVALID_SUPPLIER'),
  waybillNo:optionalText(body.waybill_no,50,'INVALID_WAYBILL'),receivedOn:dateValue(body.received_on,'INVALID_DATE'),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),
  purchaseRequestId:body.purchase_request_id===undefined||body.purchase_request_id===null||body.purchase_request_id===''?null:bodyId(body.purchase_request_id,'INVALID_PURCHASE_REQUEST'),
  purchaseOrderLineId:body.purchase_order_line_id===undefined||body.purchase_order_line_id===null||body.purchase_order_line_id===''?null:bodyId(body.purchase_order_line_id,'INVALID_PURCHASE_ORDER_LINE'),
  locationId:body.location_id===undefined||body.location_id===null||body.location_id===''?null:bodyId(body.location_id,'INVALID_LOCATION'),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
// Raf (K-083): kod, ad, kapasite (adet).
export function locationInput(body,{update=false}={}) {
 plainBody(body,update?['version','name','capacity','active']:['code','name','capacity']);
 const code=update?undefined:(typeof body.code==='string'?body.code.trim().toLocaleUpperCase('tr-TR'):body.code);
 if(!update && (typeof code!=='string' || !/^[A-Z0-9][A-Z0-9./_-]{0,29}$/.test(code))) throw bad('INVALID_LOCATION_CODE');
 return {...(update?{version:versionValue(body.version),active:body.active===undefined?true:booleanValue(body.active,'INVALID_ACTIVE')}:{code}),
  name:optionalText(body.name,120,'INVALID_NAME'),capacity:quantityValue(body.capacity,'INVALID_CAPACITY')};
}
export function decideInput(body) {
 plainBody(body,['version','result','certificate_no','note']);
 if(!['released','rejected'].includes(body.result)) throw bad('INVALID_RESULT');
 const input={version:versionValue(body.version),result:body.result,certificateNo:optionalText(body.certificate_no,100,'INVALID_CERTIFICATE'),note:optionalText(body.note,1000,'INVALID_NOTES')};
 if(input.result==='rejected' && !input.note) throw bad('REASON_REQUIRED');
 return input;
}
export function adjustInput(body) {
 plainBody(body,['version','quantity','reason']);
 return {version:versionValue(body.version),quantity:quantityValue(body.quantity,'INVALID_QUANTITY',{signed:true}),reason:reasonValue(body.reason)};
}
export function reserveInput(body) {
 plainBody(body,['work_order_id','lot_id','quantity','notes','request_id']);
 return {requestId:body.request_id===undefined||body.request_id===null||body.request_id===''?null:bodyId(body.request_id,'INVALID_REQUEST'),workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),lotId:bodyId(body.lot_id,'INVALID_LOT'),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),
  notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
// Çıkış fişi: teslim alan personel listeden seçilir ve kendi PIN'iyle onaylar (K-103; serbest isim yok).
export function issueInput(body) {
 plainBody(body,['version','quantity','issued_on','received_by_staff_id','pin','notes']);
 return {version:versionValue(body.version),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),issuedOn:dateValue(body.issued_on,'INVALID_DATE'),
  ...receiverInput(body),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
export function returnInput(body) {
 plainBody(body,['quantity','reason']);
 return {quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),reason:reasonValue(body.reason)};
}
// Çıkış isteği (K-085): iş emri, malzeme, adet, ihtiyaç tarihi.
export function requestInput(body) {
 plainBody(body,['work_order_id','item_id','quantity','needed_by','notes']);
 return {workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),itemId:bodyId(body.item_id,'INVALID_ITEM'),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),
  neededBy:dateValue(body.needed_by,'INVALID_DATE'),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
const releaseInput=body=>{plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:reasonValue(body.reason)};};
// --- Sorgu parçaları ---
// Lot bakiyesi = hareket toplamı; tahsisli (çıkışı yapılmamış) = etkin rezervasyonların kalanı (iptal / tamamlanmış iş emrinin rezervasyonu sayılmaz, K-081).
const BALANCE=`COALESCE((SELECT sum(m.quantity) FROM stock.movements m WHERE m.lot_id=t.id),0)`;
// Zimmet bakiyeyi değiştirmez, açık kaldığı sürece tahsis edilemez.
const loans=where=>`COALESCE((SELECT sum(z.quantity) FROM stock.tool_loan_lines z JOIN stock.tool_loans h ON h.id=z.loan_id WHERE h.status='issued' AND ${where}),0)`;
const RESERVED=`(${loans('z.lot_id=t.id')}+COALESCE((SELECT sum(r.quantity-r.issued_quantity) FROM stock.reservations r JOIN production.work_orders rw ON rw.id=r.work_order_id
 WHERE r.lot_id=t.id AND r.status='active' AND rw.status NOT IN ('cancelled','completed')),0))`;
const LOT_COLUMNS=`t.id::text AS id,
 (SELECT max(m.id)::text FROM stock.movements m WHERE m.lot_id=t.id) AS last_move,
 (SELECT d.id::text FROM stock.transfer_lines x JOIN stock.transfers d ON d.id=x.transfer_id WHERE x.lot_id=t.id AND d.status='dispatched') AS transit_id,t.gkk_number,t.lot_no,t.heat_no,t.certificate_no,to_char(t.received_on,'YYYY-MM-DD') AS received_on,t.received_quantity::text AS received_quantity,
 t.location_id::text AS location_id,lc.code AS location_code,t.notes,t.status,t.decision_note,t.decided_at,du.full_name AS decided_by_name,ds.full_name AS decided_by_staff_name,t.waybill_no,t.version,t.created_at,cu.full_name AS created_by_name,
 t.item_id::text AS item_id,i.code AS item_code,i.name AS item_name,i.kind AS item_kind,(SELECT k.usage FROM stock.item_kinds k WHERE k.key=i.kind) AS item_kind_usage,i.active AS item_active,i.material_grade,i.dimensions,
 t.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,t.purchase_request_id::text AS purchase_request_id,pr.number AS purchase_request_number,
 t.purchase_order_line_id::text AS purchase_order_line_id,pol.line_no AS purchase_order_line_no,po.id::text AS purchase_order_id,po.number AS purchase_order_number,${BALANCE}::text AS balance,${RESERVED}::text AS reserved`;
const LOT_FROM=`stock.lots t JOIN stock.items i ON i.id=t.item_id LEFT JOIN purchasing.requests pr ON pr.id=t.purchase_request_id
 LEFT JOIN purchasing.order_lines pol ON pol.id=t.purchase_order_line_id LEFT JOIN purchasing.orders po ON po.id=pol.order_id LEFT JOIN stock.locations lc ON lc.id=t.location_id LEFT JOIN purchasing.suppliers s ON s.id=t.supplier_id LEFT JOIN accounting.parties sp ON sp.id=s.party_id
 LEFT JOIN system.users du ON du.id=t.decided_by LEFT JOIN system.staff ds ON ds.id=t.decided_by_staff_id LEFT JOIN system.users cu ON cu.id=t.created_by`;
const n=value=>trimDecimal(value);
export const presentLot=row=>{const balance=units(row.balance), reserved=units(row.reserved), available=row.status==='released'?balance-reserved:0n;
 return {id:row.id,in_transit:Boolean(row.transit_id),gkk_number:row.gkk_number,lot_no:row.lot_no,heat_no:row.heat_no??null,certificate_no:row.certificate_no??null,received_on:row.received_on,
  received_quantity:n(row.received_quantity),location:row.location_id?{id:row.location_id,code:row.location_code}:null,notes:row.notes??null,status:row.status,waybill_no:row.waybill_no??null,version:row.version,
  created_at:iso(row.created_at),created_by:row.created_by_name??null,
  decision:row.status==='quarantine'?null:{note:row.decision_note??null,decided_at:iso(row.decided_at),decided_by:row.decided_by_staff_name??row.decided_by_name??null},
  item:{id:row.item_id,code:row.item_code,name:row.item_name,kind:row.item_kind,kind_usage:row.item_kind_usage??null,material_grade:row.material_grade??null,dimensions:row.dimensions??null},
  supplier:row.supplier_id?{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name}:null,
  purchase_request:row.purchase_request_id?{id:row.purchase_request_id,number:row.purchase_request_number}:null,
  purchase_order:row.purchase_order_line_id?{id:row.purchase_order_id,number:row.purchase_order_number,line_id:row.purchase_order_line_id,line_no:row.purchase_order_line_no}:null,
  balance:unitsText(balance),reserved:unitsText(reserved),available:unitsText(available<0n?0n:available)};};
// Raf (K-083): doluluk = raftaki (reddedilmemiş) lotların bakiyesi + raftaki yarı mamulün kalanı (K-088) / kapasite.
const LOCATION_COLUMNS=`c.id::text AS id,c.code,c.name,c.warehouse_id::text AS warehouse_id,c.capacity::text AS capacity,c.active,c.version,
 (COALESCE((SELECT sum(m.quantity) FROM stock.movements m JOIN stock.lots l ON l.id=m.lot_id WHERE l.location_id=c.id AND l.status<>'rejected'),0)
  +COALESCE((SELECT sum(y.quantity-y.issued_quantity-y.rejected_quantity) FROM stock.wip_lots y WHERE y.location_id=c.id),0)
  +COALESCE((SELECT sum(f.quantity-f.issued_quantity-f.rejected_quantity) FROM stock.finished_lots f WHERE f.location_id=c.id AND f.cancelled_at IS NULL),0))::text AS used,
 ((SELECT count(*) FROM stock.lots l WHERE l.location_id=c.id AND l.status<>'rejected' AND (SELECT sum(m.quantity) FROM stock.movements m WHERE m.lot_id=l.id)>0)
  +(SELECT count(*) FROM stock.wip_lots y WHERE y.location_id=c.id AND y.issued_quantity+y.rejected_quantity<y.quantity)
  +(SELECT count(*) FROM stock.finished_lots f WHERE f.location_id=c.id AND f.cancelled_at IS NULL AND f.issued_quantity+f.rejected_quantity<f.quantity))::int AS lot_count`;
const presentLocation=row=>{const used=units(row.used), capacity=units(row.capacity);
 return {id:row.id,warehouse_id:row.warehouse_id??null,code:row.code,name:row.name??null,capacity:n(row.capacity),active:row.active===true,version:row.version,used:unitsText(used),lot_count:row.lot_count,
  free:unitsText(capacity-used<0n?0n:capacity-used),percent:capacity>0n?Number((used*10000n)/capacity)/100:0};};
// Kart özeti: serbest, karantinadaki, tahsisli ve kullanılabilir adet; kritik stok altında mı.
export const ITEM_COLUMNS=`i.id::text AS id,i.code,i.name,i.kind,
 (SELECT k.name FROM stock.item_kinds k WHERE k.key=i.kind) AS kind_name,(SELECT k.usage FROM stock.item_kinds k WHERE k.key=i.kind) AS kind_usage,i.material_grade,i.dimensions,i.unit,i.min_quantity::text AS min_quantity,i.notes,i.active,i.version,i.created_at,i.updated_at,
 EXISTS (SELECT 1 FROM stock.lots hl WHERE hl.item_id=i.id) AS has_receipts,
 COALESCE((SELECT sum(m.quantity) FROM stock.movements m JOIN stock.lots l ON l.id=m.lot_id WHERE m.item_id=i.id AND l.status='released'),0)::text AS released,
 COALESCE((SELECT sum(m.quantity) FROM stock.movements m JOIN stock.lots l ON l.id=m.lot_id WHERE m.item_id=i.id AND l.status IN ('quarantine','held')),0)::text AS quarantine,
 (${loans('z.item_id=i.id')}+COALESCE((SELECT sum(r.quantity-r.issued_quantity) FROM stock.reservations r JOIN stock.lots l ON l.id=r.lot_id JOIN production.work_orders rw ON rw.id=r.work_order_id
  WHERE l.item_id=i.id AND r.status='active' AND rw.status NOT IN ('cancelled','completed')),0))::text AS reserved`;
export const presentItem=row=>{const released=units(row.released), reserved=units(row.reserved), available=released-reserved;
 return {id:row.id,code:row.code,name:row.name,kind:row.kind,kind_name:row.kind_name??null,kind_usage:row.kind_usage??null,material_grade:row.material_grade??null,dimensions:row.dimensions??null,unit:row.unit,min_quantity:n(row.min_quantity),
  notes:row.notes??null,active:row.active===true,has_receipts:row.has_receipts===true,version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at),
  stock:{released:unitsText(released),quarantine:unitsText(units(row.quarantine)),reserved:unitsText(reserved),available:unitsText(available)},
  below_min:row.min_quantity!==null&&row.min_quantity!==undefined&&available<units(row.min_quantity)};};
const RESERVATION_COLUMNS=`r.id::text AS id,r.status,r.quantity::text AS quantity,r.issued_quantity::text AS issued_quantity,r.notes,r.version,r.created_at,r.released_at,r.release_reason,
 cu.full_name AS created_by_name,r.work_order_id::text AS work_order_id,w.number AS work_order_number,w.status AS work_order_status,
 l.id::text AS lot_id,l.gkk_number,l.lot_no,l.heat_no,l.certificate_no,i.id::text AS item_id,i.code AS item_code,i.name AS item_name,i.material_grade,i.dimensions,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id::text,'number',x.number,'quantity',x.quantity::text,'issued_on',to_char(x.issued_on,'YYYY-MM-DD'),
  'received_by',x.received_by,'returned',COALESCE((SELECT sum(m.quantity) FROM stock.movements m WHERE m.issue_id=x.id AND m.kind='return'),0)::text) ORDER BY x.id)
  FROM stock.issues x WHERE x.reservation_id=r.id),'[]'::jsonb) AS issues`;
const RESERVATION_FROM=`stock.reservations r JOIN production.work_orders w ON w.id=r.work_order_id JOIN stock.lots l ON l.id=r.lot_id JOIN stock.items i ON i.id=l.item_id
 LEFT JOIN system.users cu ON cu.id=r.created_by`;
export const presentReservation=row=>({id:row.id,status:row.status,quantity:n(row.quantity),issued_quantity:n(row.issued_quantity),
 remaining:unitsText(units(row.quantity)-units(row.issued_quantity)),notes:row.notes??null,version:row.version,created_at:iso(row.created_at),created_by:row.created_by_name??null,
 released_at:iso(row.released_at),release_reason:row.release_reason??null,work_order:{id:row.work_order_id,number:row.work_order_number,status:row.work_order_status},
 lot:{id:row.lot_id,gkk_number:row.gkk_number,lot_no:row.lot_no,heat_no:row.heat_no??null,certificate_no:row.certificate_no??null},
 item:{id:row.item_id,code:row.item_code,name:row.item_name,material_grade:row.material_grade??null,dimensions:row.dimensions??null},
 issues:(row.issues??[]).map(x=>({...x,quantity:n(x.quantity),returned:n(x.returned)}))});
const REQUEST_COLUMNS=`q.id::text AS id,q.status,q.quantity::text AS quantity,to_char(q.needed_by,'YYYY-MM-DD') AS needed_by,q.notes,q.version,q.created_at,cu.full_name AS created_by_name,
 q.closed_at,q.cancelled_at,q.cancel_reason,q.work_order_id::text AS work_order_id,w.number AS work_order_number,w.status AS work_order_status,
 i.id::text AS item_id,i.code AS item_code,i.name AS item_name,i.material_grade,i.dimensions,
 COALESCE((SELECT sum(CASE WHEN r.status='released' THEN r.issued_quantity ELSE r.quantity END) FROM stock.reservations r WHERE r.request_id=q.id),0)::text AS reserved,
 COALESCE((SELECT sum(r.issued_quantity) FROM stock.reservations r WHERE r.request_id=q.id),0)::text AS issued,
 COALESCE((SELECT sum(m.quantity) FROM stock.movements m JOIN stock.lots l ON l.id=m.lot_id WHERE m.item_id=q.item_id AND l.status='released'),0)
  -COALESCE((SELECT sum(r.quantity-r.issued_quantity) FROM stock.reservations r JOIN stock.lots l ON l.id=r.lot_id JOIN production.work_orders rw ON rw.id=r.work_order_id
   WHERE l.item_id=q.item_id AND r.status='active' AND rw.status NOT IN ('cancelled','completed')),0)-${loans('z.item_id=q.item_id')} AS item_available`;
const REQUEST_FROM=`stock.requests q JOIN production.work_orders w ON w.id=q.work_order_id JOIN stock.items i ON i.id=q.item_id LEFT JOIN system.users cu ON cu.id=q.created_by`;
// Durum: bekliyor / kısmen tahsisli / tahsisli / verildi; gecikme (ihtiyaç tarihi geçti, tamamı verilmedi); stok yetersiz (satın alma gerekli).
export const presentRequest=(row,today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}))=>{
 const quantity=units(row.quantity), reserved=units(row.reserved), issued=units(row.issued), open=quantity-reserved, available=units(String(row.item_available));
 const progress=issued>=quantity?'issued':reserved>=quantity?'reserved':reserved>0n?'partial':'waiting';
 return {id:row.id,status:row.status,quantity:n(row.quantity),needed_by:row.needed_by,notes:row.notes??null,version:row.version,created_at:iso(row.created_at),created_by:row.created_by_name??null,
  closed_at:iso(row.closed_at),cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,
  work_order:{id:row.work_order_id,number:row.work_order_number,status:row.work_order_status},
  item:{id:row.item_id,code:row.item_code,name:row.item_name,material_grade:row.material_grade??null,dimensions:row.dimensions??null},
  reserved:unitsText(reserved),issued:unitsText(issued),to_reserve:unitsText(open<0n?0n:open),item_available:unitsText(available<0n?0n:available),progress,
  overdue:row.status==='open'&&issued<quantity&&row.needed_by<today,shortage:row.status==='open'&&open>0n&&available<open};
};
// Stok servisi. production: iş emri kilidi (production public index); staffAccounts: hesaba bağlı personel (users; GKK kararı).
export function createStock(db,{production,staffAccounts,purchasing,purchaseOrders,pins,staff}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 // Türün sıradaki kodu: PREFIX-NNNN biçimindeki en büyük numara + 1 (elle verilmiş farklı biçimli kodlar sayılmaz).
 async function nextItemCode(t,prefix) {
  // Biçim denetimi JS'te (SQL'de düzenli ifade parametre yerleştirmesiyle çakışmasın); LIKE yalnız ön ekle daraltır.
  const rows=await query(`SELECT code FROM stock.items WHERE code LIKE :pattern`,{pattern:prefix+'-%'},t), shape=new RegExp('^'+prefix+'-([0-9]{4,9})$');
  const max=rows.reduce((top,row)=>{const match=shape.exec(row.code);return match&&Number(match[1])>top?Number(match[1]):top;},0);
  return formatItemCode(prefix,max+1);
 }
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,actorId:context.actor.id,requestId:context.requestId});
 const year=async t=>(await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t))[0].year;
 const getItem=async(id,t)=>(await query(`SELECT ${ITEM_COLUMNS} FROM stock.items i WHERE i.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 async function getLot(id,t,{lock=false,receiving=false}={}) {
  if(lock) await write('SELECT id FROM stock.lots WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const lot=(await query(`SELECT ${LOT_COLUMNS} FROM ${LOT_FROM} WHERE t.id=CAST(:id AS bigint)`,{id},t))[0]??null;
  if(lock&&!receiving&&lot?.transit_id)throw new HttpError(409,'LOT_IN_TRANSIT');
  return lot;
 }
 async function getReservation(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM stock.reservations WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  return (await query(`SELECT ${RESERVATION_COLUMNS} FROM ${RESERVATION_FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 }
 const movement=(t,context,{lotId,itemId,kind,quantity,workOrderId=null,issueId=null,reason=null})=>write(`INSERT INTO stock.movements(created_by,lot_id,item_id,kind,quantity,work_order_id,issue_id,reason)
  VALUES(:actorId,CAST(:lotId AS bigint),CAST(:itemId AS bigint),:kind,CAST(:quantity AS numeric),CAST(:workOrderId AS bigint),CAST(:issueId AS bigint),:reason) RETURNING id::text AS id`,
  {actorId:context.actor.id,lotId,itemId,kind,quantity,workOrderId,issueId,reason},t).then(rows=>rows[0].id);
 // Kilit sırası: önce iş emri (atölye ve sevkiyatla aynı), sonra lot, sonra rezervasyon.
 // Çıkış isteği + bağlı satın alma talebi (K-087).
 const withPurchase=async(t,items)=>{const map=new Map((await purchasing.forStockRequests(items.map(r=>r.id),t)).map(p=>[p.stock_request_id,p]));
  return items.map(r=>{const p=map.get(r.id);return {...r,purchase_request:p?{id:p.id,number:p.number,status:p.status,quantity:trimDecimal(p.quantity)}:null};});};
 const requestDetail=async(t,id)=>(await withPurchase(t,[presentRequest((await query(`SELECT ${REQUEST_COLUMNS} FROM ${REQUEST_FROM} WHERE q.id=CAST(:id AS bigint)`,{id},t))[0])]))[0];
 const lockWorkOrder=async(t,id)=>{const workOrder=await production.lockWorkOrder(t,id);if(!workOrder) throw new HttpError(422,'INVALID_WORK_ORDER');return workOrder;};
 // Tür (K-109): biçim bozuksa veya kayıt yoksa null; etkinliği çağıran denetler.
 const kindOf=async(t,key)=>typeof key==='string'&&KIND_KEY.test(key)?(await query(`SELECT key,prefix,usage,active FROM stock.item_kinds WHERE key=:key`,{key},t))[0]??null:null;
 return Object.freeze({
  tools:toolService({query,write,transaction,audit,getLot,quantityValue}),
  documents:documentService({query,write,transaction,audit,getLot,movement,quantityValue}),
  // --- Stok kartları ---
  async items(rawQuery) {
   onlyQuery(rawQuery,['q','kind','usage','active','below_min','limit','offset']);
   if(rawQuery.kind!==undefined && !KIND_KEY.test(rawQuery.kind)) throw bad('INVALID_FILTER');
   // Kullanım süzgeci (K-109): iş emri planı hammadde gibi türlerin hepsini ister.
   if(rawQuery.usage!==undefined && !ITEM_KIND_USAGES.includes(rawQuery.usage)) throw bad('INVALID_FILTER');
   if(rawQuery.active!==undefined && !['true','false','all'].includes(rawQuery.active)) throw bad('INVALID_FILTER');
   const q=searchText(rawQuery.q), page=paging(rawQuery), where=[], values={limit:page.limit,offset:page.offset};
   const active=rawQuery.active??'true';
   if(active!=='all') where.push(active==='true'?'i.active':'NOT i.active');
   if(rawQuery.kind){where.push('i.kind=:kind');values.kind=rawQuery.kind;}
   if(rawQuery.usage){where.push('i.kind IN (SELECT k.key FROM stock.item_kinds k WHERE k.usage=:usage)');values.usage=rawQuery.usage;}
   if(q){where.push(`(i.code ILIKE :q ESCAPE '\\' OR i.name ILIKE :q ESCAPE '\\' OR i.material_grade ILIKE :q ESCAPE '\\' OR i.dimensions ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    let items=(await query(`SELECT ${ITEM_COLUMNS} FROM stock.items i ${sql} ORDER BY i.active DESC,i.code LIMIT :limit OFFSET :offset`,values,t)).map(presentItem);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM stock.items i ${sql}`,values,t);
    if(rawQuery.below_min==='true') items=items.filter(item=>item.below_min);
    return {items,total,limit:page.limit,offset:page.offset,next_offset:page.offset+page.limit<total?page.offset+page.limit:null};
   });
  },
  async itemDetail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=presentItem(found(await getItem(value,t)));
    const lots=(await query(`SELECT ${LOT_COLUMNS} FROM ${LOT_FROM} WHERE t.item_id=CAST(:id AS bigint) ORDER BY (t.status='rejected'),t.received_on DESC,t.id DESC LIMIT 200`,{id:value},t)).map(presentLot);
    return {item:{...item,lots}};
   });
  },
  // Kod önerisi: türün sıradaki otomatik kodu (kesinleşmez; kayıtta yeniden hesaplanır).
  async itemCodePreview(rawQuery) {
   onlyQuery(rawQuery,['kind']);
   return transaction(async t=>{
    const kind=await kindOf(t,rawQuery.kind);
    if(!kind?.active) throw bad('INVALID_ITEM_KIND');
    return {kind:kind.key,code:await nextItemCode(t,kind.prefix)};
   });
  },
  async createItem(context,body) {
   const input=itemInput(body);
   return runCommand(transaction,context,{name:'stock.items.create',parts:{body:input},conflicts:{stock_items_code_unique:'ITEM_CODE_TAKEN'}},async t=>{
    // Otomatik kod: aynı türde iki kart aynı anda açılırsa sıraya girer.
    // Tür etkin olmalı (pasif türde yeni kart açılmaz).
    const kind=await kindOf(t,input.kind);
    if(!kind?.active) throw new HttpError(422,'INVALID_ITEM_KIND');
    if(!input.code){await write(`SELECT pg_advisory_xact_lock(hashtext(:lockKey))`,{lockKey:'stock.item-code:'+kind.prefix},t);input.code=await nextItemCode(t,kind.prefix);}
    const [row]=await write(`INSERT INTO stock.items(created_by,updated_by,code,name,kind,material_grade,dimensions,min_quantity,notes)
     VALUES(:actorId,:actorId,:code,:name,:kind,:materialGrade,:dimensions,CAST(:minQuantity AS numeric),:notes) RETURNING id::text AS id`,{actorId:context.actor.id,...input},t);
    await audit(t,context,{action:'stock.item.created',entityType:'stock.items',entityId:row.id,after:{code:input.code,name:input.name,kind:input.kind,material_grade:input.materialGrade,
     dimensions:input.dimensions,min_quantity:input.minQuantity}});
    return {status:201,body:{item:presentItem(await getItem(row.id,t))}};
   });
  },
  async updateItem(context,id,body) {
   const targetId=recordId(id), input=itemInput(body,{update:true});
   return runCommand(transaction,context,{name:'stock.items.update',parts:{id:targetId,body:input}},async t=>{
    const current=found(await getItem(targetId,t));
    const rows=await write(`UPDATE stock.items SET name=:name,material_grade=:materialGrade,dimensions=:dimensions,min_quantity=CAST(:minQuantity AS numeric),notes=:notes,active=:active,
     version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id`,{...input,id:targetId,actorId:context.actor.id},t);
    if(!rows.length) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(t,context,{action:input.active===false&&current.active?'stock.item.deactivated':'stock.item.updated',entityType:'stock.items',entityId:targetId,
     before:{name:current.name,material_grade:current.material_grade,dimensions:current.dimensions,min_quantity:n(current.min_quantity),active:current.active},
     after:{name:input.name,material_grade:input.materialGrade,dimensions:input.dimensions,min_quantity:input.minQuantity,active:input.active}});
    return {status:200,body:{item:presentItem(await getItem(targetId,t))}};
   });
  },
  // --- Raflar (K-083): doluluk = raftaki (reddedilmemiş) lotların bakiyesi + raftaki yarı mamulün kalanı (K-088) / kapasite. ---
  async locations(rawQuery) {
   onlyQuery(rawQuery,['active']);
   if(rawQuery.active!==undefined && !['true','all'].includes(rawQuery.active)) throw bad('INVALID_FILTER');
   const rows=await transaction(t=>query(`SELECT ${LOCATION_COLUMNS} FROM stock.locations c ${rawQuery.active==='all'?'':'WHERE c.active'} ORDER BY c.code`,{},t));
   return {items:rows.map(presentLocation)};
  },
  // Raf içeriği: rafın doluluğu, raftaki (reddedilmemiş, bakiyesi olan) lotlar ve raftaki yarı mamul (üretime verilmemiş kalan). Doluluk hesabıyla aynı kapsam.
  async locationDetail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const location=presentLocation(found((await query(`SELECT ${LOCATION_COLUMNS} FROM stock.locations c WHERE c.id=CAST(:id AS bigint)`,{id:value},t))[0]));
    const lots=(await query(`SELECT ${LOT_COLUMNS} FROM ${LOT_FROM} WHERE t.location_id=CAST(:id AS bigint) AND t.status<>'rejected' AND ${BALANCE}>0
     ORDER BY i.code,t.received_on,t.id LIMIT 500`,{id:value},t)).map(presentLot);
    const semi=(await query(`SELECT y.id::text AS id,r.number AS gkk_number,y.quantity::text AS quantity,(y.issued_quantity+y.rejected_quantity)::text AS issued_quantity,to_char(y.stored_on,'YYYY-MM-DD') AS stored_on,
      w.id::text AS work_order_id,w.number AS work_order_number,w.is_urgent,l.part_no,l.description AS part_name,l.lot_no
     FROM stock.wip_lots y JOIN external.receipts r ON r.id=y.receipt_id JOIN production.work_orders w ON w.id=y.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id
     WHERE y.location_id=CAST(:id AS bigint) AND y.issued_quantity+y.rejected_quantity<y.quantity ORDER BY y.stored_on,y.id LIMIT 500`,{id:value},t)).map(row=>({id:row.id,gkk_number:row.gkk_number,
      quantity:n(row.quantity),issued_quantity:n(row.issued_quantity),remaining:unitsText(units(row.quantity)-units(row.issued_quantity)),stored_on:row.stored_on??null,
      work_order:{id:row.work_order_id,number:row.work_order_number,is_urgent:row.is_urgent===true,part_no:row.part_no,part_name:row.part_name??null,lot_no:row.lot_no??null}}));
    // Bitmiş ürün (K-132): raftaki kalan.
    const finished=(await query(`SELECT f.id::text AS id,f.number,(f.quantity-f.issued_quantity-f.rejected_quantity)::text AS remaining,to_char(f.stored_on,'YYYY-MM-DD') AS stored_on,w.id::text AS work_order_id,
      w.number AS work_order_number,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no FROM stock.finished_lots f JOIN production.work_orders w ON w.id=f.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id
     WHERE f.location_id=CAST(:id AS bigint) AND f.cancelled_at IS NULL AND f.issued_quantity+f.rejected_quantity<f.quantity ORDER BY f.stored_on,f.id LIMIT 500`,{id:value},t)).map(row=>({id:row.id,number:row.number,
      remaining:n(row.remaining),stored_on:row.stored_on,work_order:{id:row.work_order_id,number:row.work_order_number,part_no:row.part_no,part_name:row.part_name??null,drawing_revision:row.drawing_revision??null,lot_no:row.lot_no??null}}));
    return {location,lots,semi_finished:semi,finished_goods:finished};
   });
  },
  async createLocation(context,body) {
   const input=locationInput(body);
   return runCommand(transaction,context,{name:'stock.locations.create',parts:{body:input},conflicts:{locations_code_unique:'LOCATION_CODE_TAKEN'}},async t=>{
    const [row]=await write(`INSERT INTO stock.locations(created_by,updated_by,code,name,capacity) VALUES(:actorId,:actorId,:code,:name,CAST(:capacity AS numeric)) RETURNING id::text AS id`,
     {actorId:context.actor.id,...input},t);
    await audit(t,context,{action:'stock.location.created',entityType:'stock.locations',entityId:row.id,after:{code:input.code,name:input.name,capacity:input.capacity}});
    return {status:201,body:{item:{id:row.id,code:input.code,name:input.name,capacity:input.capacity,active:true,version:0}}};
   });
  },
  async updateLocation(context,id,body) {
   const targetId=recordId(id), input=locationInput(body,{update:true});
   return runCommand(transaction,context,{name:'stock.locations.update',parts:{id:targetId,body:input}},async t=>{
    const [current]=await query(`SELECT code,name,capacity::text AS capacity,active FROM stock.locations WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:targetId},t);
    if(!current) throw new HttpError(404,'NOT_FOUND');
    if(!input.active&&(await query(`SELECT 1 FROM stock.transfer_lines x JOIN stock.transfers d ON d.id=x.transfer_id
     WHERE x.to_location_id=:id AND d.status='dispatched' LIMIT 1`,{id:targetId},t)).length)throw new HttpError(409,'SHELF_IN_TRANSIT');
    const rows=await write(`UPDATE stock.locations SET name=:name,capacity=CAST(:capacity AS numeric),active=:active,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id,version`,{...input,id:targetId,actorId:context.actor.id},t);
    if(!rows.length) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(t,context,{action:'stock.location.updated',entityType:'stock.locations',entityId:targetId,before:{name:current.name,capacity:n(current.capacity),active:current.active},
     after:{name:input.name,capacity:input.capacity,active:input.active}});
    return {status:200,body:{item:{id:targetId,code:current.code,name:input.name,capacity:input.capacity,active:input.active,version:rows[0].version}}};
   });
  },
  // --- Lotlar ---
  async lots(rawQuery) {
   onlyQuery(rawQuery,['q','status','item_id','limit','offset']);
   if(rawQuery.status!==undefined && ![...LOT_STATUSES,'all','usable'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const q=searchText(rawQuery.q), page=paging(rawQuery), where=[], values={limit:page.limit+1,offset:page.offset}, status=rawQuery.status??'all';
   if(status==='usable') where.push(`t.status='released'`); else if(status!=='all'){where.push('t.status=:status');values.status=status;}
   if(rawQuery.item_id){where.push('t.item_id=CAST(:itemId AS bigint)');values.itemId=bodyId(rawQuery.item_id,'INVALID_FILTER');}
   if(q){where.push(`(t.gkk_number ILIKE :q ESCAPE '\\' OR t.lot_no ILIKE :q ESCAPE '\\' OR t.heat_no ILIKE :q ESCAPE '\\' OR t.certificate_no ILIKE :q ESCAPE '\\' OR i.code ILIKE :q ESCAPE '\\' OR i.name ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT ${LOT_COLUMNS} FROM ${LOT_FROM} ${sql} ORDER BY (t.status='quarantine') DESC,t.id DESC LIMIT :limit OFFSET :offset`,values,t));
   let items=rows.slice(0,page.limit).map(presentLot);
   // Tahsis seçimi: yalnız kullanılabilir adedi olan serbest lotlar.
   if(status==='usable') items=items.filter(lot=>units(lot.available)>0n);
   return {items,has_more:rows.length>page.limit,limit:page.limit,offset:page.offset,next_offset:rows.length>page.limit?page.offset+page.limit:null};
  },
  async lotDetail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const lot=presentLot(found(await getLot(value,t)));
    const movements=await query(`SELECT m.id::text AS id,m.kind,m.quantity::text AS quantity,m.reason,m.created_at,u.full_name AS created_by_name,w.number AS work_order_number,x.number AS issue_number
     FROM stock.movements m LEFT JOIN system.users u ON u.id=m.created_by LEFT JOIN production.work_orders w ON w.id=m.work_order_id LEFT JOIN stock.issues x ON x.id=m.issue_id
     WHERE m.lot_id=CAST(:id AS bigint) ORDER BY m.id`,{id:value},t);
    return {item:{...lot,movements:movements.map(m=>({id:m.id,kind:m.kind,quantity:n(m.quantity),reason:m.reason??null,created_at:iso(m.created_at),created_by:m.created_by_name??null,
     work_order:m.work_order_number??null,issue:m.issue_number??null}))}};
   });
  },
  // Mal kabul: lot açılır, GKK numarası verilir, kabul hareketi yazılır; lot karantinadadır (K-080).
  async receive(context,body) {
   const input=receiveInput(body);
   return runCommand(transaction,context,{name:'stock.lots.receive',parts:{body:input},conflicts:{lots_item_lot_unique:'LOT_NO_TAKEN'}},async t=>{
    const item=await getItem(input.itemId,t);
    if(!item) throw new HttpError(422,'INVALID_ITEM');
    if(!item.active) throw new HttpError(422,'ITEM_INACTIVE');
    if(input.supplierId && !(await query('SELECT 1 FROM purchasing.suppliers WHERE id=CAST(:id AS bigint)',{id:input.supplierId},t)).length) throw new HttpError(422,'INVALID_SUPPLIER');
    if(input.locationId && !(await query('SELECT 1 FROM stock.locations WHERE id=CAST(:id AS bigint) AND active',{id:input.locationId},t)).length) throw new HttpError(422,'INVALID_LOCATION');
    // Satın alma siparişi kalemine bağlı mal kabul (K-099): sipariş gönderilmiş, aynı malzeme / tedarikçi / talep, kalem adedi aşılmaz.
    // Kalemin tedarikçisi ve talebi boş bırakılmışsa kalemden alınır. Kilit sırası: sipariş → talep.
    if(input.purchaseOrderLineId) {
     const link=await purchaseOrders.checkLineForReceipt(t,input.purchaseOrderLineId,{itemId:input.itemId,supplierId:input.supplierId,purchaseRequestId:input.purchaseRequestId,quantity:input.quantity});
     input.supplierId=input.supplierId??link.supplierId; input.purchaseRequestId=input.purchaseRequestId??link.requestId;
    }
    // Satın alma talebine bağlı mal kabul (K-087): açık / sipariş verilmiş, aynı malzeme.
    if(input.purchaseRequestId) await purchasing.checkForReceipt(t,input.purchaseRequestId,input.itemId);
    // Etkin satın alma siparişine bağlı talebe kalemsiz kabul yapılmaz (talep kapanıp sipariş açık kalmasın; K-099).
    if(input.purchaseRequestId && !input.purchaseOrderLineId && await purchaseOrders.activeOrderForRequest(t,input.purchaseRequestId))
     throw new HttpError(409,'PURCHASE_ORDER_LINE_REQUIRED');
    const value=await year(t), gkk=formatGkkNumber(value,await nextNumber(t,{kind:'quality.gkk',year:value,actorId:context.actor.id}));
    const [row]=await write(`INSERT INTO stock.lots(created_by,updated_by,item_id,gkk_number,lot_no,heat_no,certificate_no,supplier_id,waybill_no,received_on,received_quantity,location_id,notes,purchase_request_id,purchase_order_line_id)
     VALUES(:actorId,:actorId,CAST(:itemId AS bigint),:gkk,:lotNo,:heatNo,:certificateNo,CAST(:supplierId AS bigint),:waybillNo,CAST(:receivedOn AS date),CAST(:quantity AS numeric),CAST(:locationId AS bigint),:notes,CAST(:purchaseRequestId AS bigint),CAST(:purchaseOrderLineId AS bigint))
     RETURNING id::text AS id`,{actorId:context.actor.id,gkk,...input},t);
    await movement(t,context,{lotId:row.id,itemId:input.itemId,kind:'receipt',quantity:input.quantity});
    if(input.purchaseRequestId) await purchasing.receiptRecorded(t,{actorId:context.actor.id,requestId:context.requestId},input.purchaseRequestId);
    if(input.purchaseOrderLineId) await purchaseOrders.receiptRecorded(t,{actorId:context.actor.id,requestId:context.requestId},input.purchaseOrderLineId);
    await audit(t,context,{action:'stock.lot.received',entityType:'stock.lots',entityId:row.id,after:{gkk_number:gkk,item:item.code,lot_no:input.lotNo,heat_no:input.heatNo,
     certificate_no:input.certificateNo,quantity:input.quantity,received_on:input.receivedOn,status:'quarantine',purchase_request_id:input.purchaseRequestId,purchase_order_line_id:input.purchaseOrderLineId}});
    return {status:201,body:{item:presentLot(await getLot(row.id,t))}};
   });
  },
  // GKK kararı (K-080): kalite personeline bağlı hesap. Serbest bırakma sertifika no ister (karar anında da yazılabilir); ret gerekçe ister.
  async decide(context,id,body) {
   const targetId=recordId(id), input=decideInput(body);
   return runCommand(transaction,context,{name:'stock.lots.decide-quality',parts:{id:targetId,body:input}},async t=>{
    const staff=await staffAccounts.forUser(t,context.actor.id);
    if(!staff) throw new HttpError(422,'QUALITY_STAFF_ACCOUNT_REQUIRED');
    if(staff.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');
    const lot=found(await getLot(targetId,t,{lock:true}));
    if(lot.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(lot.status!=='quarantine') throw new HttpError(409,'LOT_ALREADY_DECIDED');
    const certificate=input.certificateNo??lot.certificate_no??null;
    if(input.result==='released' && !certificate) throw new HttpError(422,'CERTIFICATE_REQUIRED');
    await write(`UPDATE stock.lots SET status=:result,certificate_no=:certificate,decision_note=:note,decided_at=now(),decided_by=:actorId,decided_by_staff_id=CAST(:staffId AS bigint),
     version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{result:input.result,certificate,note:input.note,actorId:context.actor.id,staffId:staff.id,id:targetId},t);
    await audit(t,context,{action:'stock.lot.quality-decided',entityType:'stock.lots',entityId:targetId,reason:input.result==='rejected'?input.note:null,before:{status:'quarantine'},
     after:{status:input.result,gkk_number:lot.gkk_number,lot_no:lot.lot_no,certificate_no:certificate,decided_by_staff_id:staff.id,decided_by_staff_name:staff.full_name}});
    return {status:200,body:{item:presentLot(await getLot(targetId,t))}};
   });
  },
  // Sayım düzeltmesi (K-082): karşı hareket; bakiye negatif olamaz ve tahsisli adedin altına inemez.
  async adjust(context,id,body) {
   const targetId=recordId(id), input=adjustInput(body);
   return runCommand(transaction,context,{name:'stock.movements.adjust',parts:{id:targetId,body:input}},async t=>{
    const lot=found(await getLot(targetId,t,{lock:true}));
    if(lot.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    const after=units(lot.balance)+units(input.quantity);
    if(after<0n) throw new HttpError(409,'NEGATIVE_STOCK');
    if(lot.status==='released' && after<units(lot.reserved)) throw new HttpError(409,'STOCK_RESERVED');
    await movement(t,context,{lotId:targetId,itemId:lot.item_id,kind:'adjustment',quantity:input.quantity,reason:input.reason});
    await write(`UPDATE stock.lots SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.lot.adjusted',entityType:'stock.lots',entityId:targetId,reason:input.reason,before:{balance:n(lot.balance)},
     after:{balance:unitsText(after),quantity:input.quantity,gkk_number:lot.gkk_number,lot_no:lot.lot_no}});
    return {status:200,body:{item:presentLot(await getLot(targetId,t))}};
   });
  },
  // --- Çıkış istekleri (K-085) ---
  // Satın almaya aktar (K-087): sonradan eksik çıkarsa eksik adet için talep; aynı istek için ikinci talep açılmaz.
  async toPurchasing(context,id) {
   const targetId=recordId(id);
   return runCommand(transaction,context,{name:'stock.requests.to-purchasing',parts:{id:targetId}},async t=>{
    const [head]=await query(`SELECT work_order_id::text AS work_order_id FROM stock.requests WHERE id=CAST(:id AS bigint)`,{id:targetId},t);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    const workOrder=await lockWorkOrder(t,head.work_order_id);
    await write('SELECT id FROM stock.requests WHERE id=CAST(:id AS bigint) FOR UPDATE',{id:targetId},t);
    const request=await requestDetail(t,targetId);
    if(request.status!=='open') throw new HttpError(409,'REQUEST_NOT_OPEN');
    const shortage=units(request.to_reserve)-units(request.item_available);
    if(shortage<=0n) throw new HttpError(409,'NO_SHORTAGE');
    await purchasing.openForShortage(t,{actorId:context.actor.id,requestId:context.requestId},{itemId:request.item.id,quantity:unitsText(shortage),neededBy:request.needed_by,
     stockRequestId:targetId,workOrderId:request.work_order.id,source:'transfer',notes:`Çıkış isteği: ${workOrder.number} · ${request.item.code}`});
    return {status:201,body:{item:await requestDetail(t,targetId)}};
   });
  },
  async requests(rawQuery) {
   onlyQuery(rawQuery,['status','work_order_id','limit','offset']);
   if(rawQuery.status!==undefined && !['open','all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), where=[], values={limit:page.limit+1,offset:page.offset};
   if((rawQuery.status??'open')==='open') where.push(`q.status='open'`);
   if(rawQuery.work_order_id){where.push('q.work_order_id=CAST(:workOrderId AS bigint)');values.workOrderId=bodyId(rawQuery.work_order_id,'INVALID_FILTER');}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${REQUEST_COLUMNS} FROM ${REQUEST_FROM} ${sql} ORDER BY q.status='open' DESC,q.needed_by,q.id LIMIT :limit OFFSET :offset`,values,t);
    const items=await withPurchase(t,rows.slice(0,page.limit).map(row=>presentRequest(row)));
    return {items,has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
   });
  },
  async createRequest(context,body) {
   const input=requestInput(body);
   return runCommand(transaction,context,{name:'stock.requests.create',parts:{body:input}},async t=>{
    const workOrder=await lockWorkOrder(t,input.workOrderId);
    if(['cancelled','completed'].includes(workOrder.status)) throw new HttpError(409,'WORK_ORDER_CLOSED');
    const item=await getItem(input.itemId,t);
    if(!item) throw new HttpError(422,'INVALID_ITEM');
    if(!item.active) throw new HttpError(422,'ITEM_INACTIVE');
    const [row]=await write(`INSERT INTO stock.requests(created_by,updated_by,work_order_id,item_id,quantity,needed_by,notes) VALUES(:actorId,:actorId,CAST(:workOrderId AS bigint),
     CAST(:itemId AS bigint),CAST(:quantity AS numeric),CAST(:neededBy AS date),:notes) RETURNING id::text AS id`,{actorId:context.actor.id,...input},t);
    await audit(t,context,{action:'stock.request.created',entityType:'stock.requests',entityId:row.id,after:{work_order:workOrder.number,item:item.code,quantity:input.quantity,needed_by:input.neededBy}});
    // K-087: kullanılabilir stok yetmiyorsa eksik adet için satın alma talebi kendiliğinden açılır.
    const created=presentRequest((await query(`SELECT ${REQUEST_COLUMNS} FROM ${REQUEST_FROM} WHERE q.id=CAST(:id AS bigint)`,{id:row.id},t))[0]);
    const shortage=units(created.to_reserve)-units(created.item_available);
    if(shortage>0n) await purchasing.openForShortage(t,{actorId:context.actor.id,requestId:context.requestId},{itemId:input.itemId,quantity:unitsText(shortage),neededBy:input.neededBy,
     stockRequestId:row.id,workOrderId:input.workOrderId,source:'auto',notes:`Çıkış isteği: ${workOrder.number} · ${item.code}`});
    return {status:201,body:{item:await requestDetail(t,row.id)}};
   });
  },
  // İptal: yalnız henüz tahsis bağlanmamış açık istek.
  async cancelRequest(context,id,body) {
   const targetId=recordId(id), input=releaseInput(body);
   return runCommand(transaction,context,{name:'stock.requests.cancel',parts:{id:targetId,body:input}},async t=>{
    const [current]=await query(`SELECT work_order_id::text AS work_order_id FROM stock.requests WHERE id=CAST(:id AS bigint)`,{id:targetId},t);
    if(!current) throw new HttpError(404,'NOT_FOUND');
    await lockWorkOrder(t,current.work_order_id);
    const [row]=await write(`SELECT version,status,(SELECT count(*) FROM stock.reservations r WHERE r.request_id=q.id AND r.status<>'released')::int AS linked FROM stock.requests q
     WHERE q.id=CAST(:id AS bigint) FOR UPDATE`,{id:targetId},t);
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='open') throw new HttpError(409,'REQUEST_NOT_OPEN');
    if(row.linked) throw new HttpError(409,'REQUEST_HAS_RESERVATIONS');
    await write(`UPDATE stock.requests SET status='cancelled',cancelled_at=now(),cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {reason:input.reason,actorId:context.actor.id,id:targetId},t);
    await audit(t,context,{action:'stock.request.cancelled',entityType:'stock.requests',entityId:targetId,reason:input.reason,before:{status:'open'},after:{status:'cancelled'}});
    return {status:200,body:{item:await requestDetail(t,targetId)}};
   });
  },
  // --- İş emri malzemeleri (K-081) ---
  async workOrderMaterials(id) {
   const value=recordId(id);
   return transaction(async t=>({items:(await query(`SELECT ${RESERVATION_COLUMNS} FROM ${RESERVATION_FROM} WHERE r.work_order_id=CAST(:id AS bigint) ORDER BY r.id`,{id:value},t)).map(presentReservation)}));
  },
  async reservations(rawQuery) {
   onlyQuery(rawQuery,['status','limit','offset']);
   if(rawQuery.status!==undefined && !['open','all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), open=(rawQuery.status??'open')==='open';
   const rows=await transaction(t=>query(`SELECT ${RESERVATION_COLUMNS} FROM ${RESERVATION_FROM} ${open?`WHERE r.status='active' AND w.status NOT IN ('cancelled','completed')`:''}
    ORDER BY r.id DESC LIMIT :limit OFFSET :offset`,{limit:page.limit+1,offset:page.offset},t));
   return {items:rows.slice(0,page.limit).map(presentReservation),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  // Tahsis: serbest lottan, kullanılabilir adet kadar; iş emri iptal / tamamlanmış olmamalı.
  async reserve(context,body) {
   const input=reserveInput(body);
   return runCommand(transaction,context,{name:'stock.reservations.reserve',parts:{body:input}},async t=>{
    const workOrder=await lockWorkOrder(t,input.workOrderId);
    if(['cancelled','completed'].includes(workOrder.status)) throw new HttpError(409,'WORK_ORDER_CLOSED');
    const lot=await getLot(input.lotId,t,{lock:true});
    if(!lot) throw new HttpError(422,'INVALID_LOT');
    if(lot.status!=='released') throw new HttpError(409,'LOT_NOT_RELEASED');
    if(units(input.quantity)>units(presentLot(lot).available)) throw new HttpError(409,'STOCK_NOT_AVAILABLE');
    // İsteğe bağlı tahsis (K-085): açık istek, aynı iş emri ve malzeme; isteğin kalanını aşamaz.
    if(input.requestId) {
     const [request]=await write(`SELECT q.work_order_id::text AS work_order_id,q.item_id::text AS item_id,q.status,q.quantity::text AS quantity,
      COALESCE((SELECT sum(CASE WHEN r.status='released' THEN r.issued_quantity ELSE r.quantity END) FROM stock.reservations r WHERE r.request_id=q.id),0)::text AS reserved
      FROM stock.requests q WHERE q.id=CAST(:id AS bigint) FOR UPDATE`,{id:input.requestId},t);
     if(!request || request.status!=='open') throw new HttpError(409,'REQUEST_NOT_OPEN');
     if(request.work_order_id!==input.workOrderId || request.item_id!==lot.item_id) throw new HttpError(422,'REQUEST_MISMATCH');
     if(units(request.reserved)+units(input.quantity)>units(request.quantity)) throw new HttpError(409,'REQUEST_QUANTITY_EXCEEDS');
    }
    const [row]=await write(`INSERT INTO stock.reservations(created_by,updated_by,work_order_id,lot_id,quantity,notes,request_id) VALUES(:actorId,:actorId,CAST(:workOrderId AS bigint),
     CAST(:lotId AS bigint),CAST(:quantity AS numeric),:notes,CAST(:requestId AS bigint)) RETURNING id::text AS id`,{actorId:context.actor.id,...input},t);
    await audit(t,context,{action:'stock.material.reserved',entityType:'stock.reservations',entityId:row.id,after:{work_order:workOrder.number,item:lot.item_code,
     gkk_number:lot.gkk_number,lot_no:lot.lot_no,quantity:input.quantity}});
    return {status:201,body:{item:presentReservation(await getReservation(row.id,t))}};
   });
  },
  // Tahsis iptali: çıkışı yapılmamış kalan serbest kalır (çıkış yapılmış kısım kayıtta kalır).
  async releaseReservation(context,id,body) {
   const targetId=recordId(id), input=releaseInput(body);
   return runCommand(transaction,context,{name:'stock.reservations.release',parts:{id:targetId,body:input}},async t=>{
    const current=found(await getReservation(targetId,t));
    await lockWorkOrder(t,current.work_order_id);
    const row=found(await getReservation(targetId,t,{lock:true}));
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='active') throw new HttpError(409,'RESERVATION_NOT_ACTIVE');
    await write(`UPDATE stock.reservations SET status='released',released_at=now(),release_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{reason:input.reason,actorId:context.actor.id,id:targetId},t);
    await audit(t,context,{action:'stock.material.reservation-released',entityType:'stock.reservations',entityId:targetId,reason:input.reason,before:{status:'active'},
     after:{status:'released',work_order:row.work_order_number,gkk_number:row.gkk_number,released_quantity:unitsText(units(row.quantity)-units(row.issued_quantity))}});
    return {status:200,body:{item:presentReservation(await getReservation(targetId,t))}};
   });
  },
  // Çıkış fişi (K-081): tahsisin kalanından; stok bu anda düşer (MCF-YYYY-NNNN).
  async issue(context,id,body) {
   const targetId=recordId(id), {pin:_pin,...input}=issueInput(body);
   // Teslim alanın PIN'i komuttan önce, transaction dışında doğrulanır; özet PIN içermez.
   const receiver=await verifyReceiver(pins,context,{receivedByStaffId:input.receivedByStaffId,pin:_pin});
   return runCommand(transaction,context,{name:'stock.issues.issue',parts:{id:targetId,body:input}},async t=>{
    const current=found(await getReservation(targetId,t));
    const workOrder=await lockWorkOrder(t,current.work_order_id);
    if(['cancelled','completed'].includes(workOrder.status)) throw new HttpError(409,'WORK_ORDER_CLOSED');
    const lot=found(await getLot(current.lot_id,t,{lock:true}));
    const row=found(await getReservation(targetId,t,{lock:true}));
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='active') throw new HttpError(409,'RESERVATION_NOT_ACTIVE');
    if(lot.status!=='released') throw new HttpError(409,'LOT_NOT_RELEASED');
    const remaining=units(row.quantity)-units(row.issued_quantity);
    if(units(input.quantity)>remaining) throw new HttpError(409,'ISSUE_QUANTITY_EXCEEDS');
    if(units(input.quantity)>units(lot.balance)) throw new HttpError(409,'NEGATIVE_STOCK');
    const value=await year(t), number=formatIssueNumber(value,await nextNumber(t,{kind:'stock.issue',year:value,actorId:context.actor.id}));
    const [issue]=await write(`INSERT INTO stock.issues(created_by,number,reservation_id,work_order_id,lot_id,quantity,issued_on,received_by,received_by_staff_id,notes) VALUES(:actorId,:number,CAST(:id AS bigint),
     CAST(:workOrderId AS bigint),CAST(:lotId AS bigint),CAST(:quantity AS numeric),CAST(:issuedOn AS date),:receivedBy,CAST(:receivedByStaffId AS bigint),:notes) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,id:targetId,workOrderId:row.work_order_id,lotId:row.lot_id,...input,receivedBy:receiver.full_name,receivedByStaffId:receiver.id},t);
    await movement(t,context,{lotId:row.lot_id,itemId:row.item_id,kind:'issue',quantity:'-'+input.quantity,workOrderId:row.work_order_id,issueId:issue.id});
    const full=units(input.quantity)===remaining;
    await write(`UPDATE stock.reservations SET issued_quantity=issued_quantity+CAST(:quantity AS numeric),${full?`status='issued',`:''}version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{quantity:input.quantity,actorId:context.actor.id,id:targetId},t);
    // Bağlı istek: çıkışı tamamlanınca kapanır (K-085).
    await write(`UPDATE stock.requests q SET status='closed',closed_at=now(),version=version+1,updated_at=now(),updated_by=:actorId
     WHERE q.id=(SELECT request_id FROM stock.reservations WHERE id=CAST(:id AS bigint)) AND q.status='open'
     AND (SELECT COALESCE(sum(r.issued_quantity),0) FROM stock.reservations r WHERE r.request_id=q.id)>=q.quantity RETURNING q.id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.material.issued',entityType:'stock.issues',entityId:issue.id,after:{number,work_order:row.work_order_number,item:row.item_code,
     gkk_number:row.gkk_number,lot_no:row.lot_no,quantity:input.quantity,issued_on:input.issuedOn,received_by:receiver.full_name,received_by_staff_id:receiver.id}});
    return {status:201,body:{item:presentReservation(await getReservation(targetId,t))}};
   });
  },
  // İade (K-082): çıkış fişinden geri dönen malzeme aynı lota karşı hareketle girer (iade toplamı çıkışı aşamaz).
  async returnIssue(context,id,body) {
   const targetId=recordId(id), input=returnInput(body);
   return runCommand(transaction,context,{name:'stock.issues.return',parts:{id:targetId,body:input}},async t=>{
    const [head]=await query(`SELECT x.work_order_id::text AS work_order_id,x.lot_id::text AS lot_id,x.reservation_id::text AS reservation_id FROM stock.issues x WHERE x.id=CAST(:id AS bigint)`,{id:targetId},t);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    const workOrder=await lockWorkOrder(t,head.work_order_id);
    const lot=found(await getLot(head.lot_id,t,{lock:true}));
    const [issue]=await query(`SELECT x.number,x.quantity::text AS quantity,COALESCE((SELECT sum(m.quantity) FROM stock.movements m WHERE m.issue_id=x.id AND m.kind='return'),0)::text AS returned
     FROM stock.issues x WHERE x.id=CAST(:id AS bigint)`,{id:targetId},t);
    if(units(input.quantity)>units(issue.quantity)-units(issue.returned)) throw new HttpError(409,'RETURN_QUANTITY_EXCEEDS');
    await movement(t,context,{lotId:head.lot_id,itemId:lot.item_id,kind:'return',quantity:input.quantity,workOrderId:head.work_order_id,issueId:targetId,reason:input.reason});
    await write(`UPDATE stock.lots SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:head.lot_id,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.material.returned',entityType:'stock.issues',entityId:targetId,reason:input.reason,after:{issue:issue.number,work_order:workOrder.number,
     gkk_number:lot.gkk_number,quantity:input.quantity}});
    return {status:200,body:{item:presentReservation(await getReservation(head.reservation_id,t))}};
   });
  },
  // Hareket defteri: kart, lot veya iş emrine göre.
  // Teslim alabilecek personel (K-103): etkin ve PIN'i belirlenmiş. Çıkış ekranındaki seçim listesi.
  async receivers() {
   const rows=await transaction(t=>staff.listActive(t));
   return {items:rows.filter(row=>row.active!==false&&row.has_pin===true).map(presentReceiver)};
  },
  // Depo hareket defteri (K-103): depodaki bütün olaylar tek listede — kim, ne zaman, ne, ne kadar, kime.
  // Kaynaklar: stok kartı açılışı, mal kabul, GKK kararı, tahsis / tahsis iptali, çıkış, iade, sayım düzeltmesi, yarı mamul depo girişi / üretime verme, kalibrasyon.
  async ledger(rawQuery) {
   onlyQuery(rawQuery,['kind','item_id','work_order_id','from','to','limit','offset']);
   if(rawQuery.kind!==undefined && !LEDGER_KINDS.includes(rawQuery.kind)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), where=[], values={limit:page.limit+1,offset:page.offset};
   if(rawQuery.kind){where.push('e.kind=:kind');values.kind=rawQuery.kind;}
   for(const [key,column] of [['item_id','e.item_id'],['work_order_id','e.work_order_id']])
    if(rawQuery[key]!==undefined){where.push(`${column}=CAST(:${key} AS bigint)`);values[key]=bodyId(rawQuery[key],'INVALID_FILTER');}
   // Tarih aralığı Türkiye saatine göre (gün dahil).
   if(rawQuery.from!==undefined){where.push(`e.at>=(CAST(:from AS date)::timestamp AT TIME ZONE 'Europe/Istanbul')`);values.from=dateValue(rawQuery.from,'INVALID_FILTER');}
   if(rawQuery.to!==undefined){where.push(`e.at<((CAST(:to AS date)+1)::timestamp AT TIME ZONE 'Europe/Istanbul')`);values.to=dateValue(rawQuery.to,'INVALID_FILTER');}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT e.*,u.full_name AS actor_name FROM (${LEDGER_SQL}) e LEFT JOIN system.users u ON u.id=e.actor_id
    ${sql} ORDER BY e.at DESC,e.kind,e.ref_id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(presentLedger),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset,kinds:LEDGER_KINDS};
  },
  async movements(rawQuery) {
   onlyQuery(rawQuery,['item_id','lot_id','work_order_id','limit','offset']);
   const page=paging(rawQuery), where=[], values={limit:page.limit+1,offset:page.offset};
   for(const [key,column] of [['item_id','m.item_id'],['lot_id','m.lot_id'],['work_order_id','m.work_order_id']])
    if(rawQuery[key]!==undefined){where.push(`${column}=CAST(:${key} AS bigint)`);values[key]=bodyId(rawQuery[key],'INVALID_FILTER');}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT m.id::text AS id,m.kind,m.quantity::text AS quantity,m.reason,m.created_at,u.full_name AS created_by_name,i.code AS item_code,i.name AS item_name,
    l.gkk_number,l.lot_no,w.number AS work_order_number,x.number AS issue_number FROM stock.movements m JOIN stock.items i ON i.id=m.item_id JOIN stock.lots l ON l.id=m.lot_id
    LEFT JOIN system.users u ON u.id=m.created_by LEFT JOIN production.work_orders w ON w.id=m.work_order_id LEFT JOIN stock.issues x ON x.id=m.issue_id
    ${sql} ORDER BY m.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(m=>({id:m.id,kind:m.kind,quantity:n(m.quantity),reason:m.reason??null,created_at:iso(m.created_at),created_by:m.created_by_name??null,
    item:{code:m.item_code,name:m.item_name},lot:{gkk_number:m.gkk_number,lot_no:m.lot_no},work_order:m.work_order_number??null,issue:m.issue_number??null})),has_more:rows.length>page.limit,
    limit:page.limit,offset:page.offset};
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / depo çekirdeği (firma mimari belgesi Bölüm 07–08; K-079…K-082). Tablolar stock.items, stock.lots, stock.reservations,
 * stock.issues, stock.movements (salt ekleme).
 * Akış: stok kartı → mal kabul (lot / heat no, sertifika; GKK no; karantina) → GKK kararı (serbest: sertifika şart / ret: gerekçe) → iş emrine
 * tahsis (serbest lottan, kullanılabilir adet kadar) → çıkış fişi (MCF no; stok düşer) → iade / sayım düzeltmesi (karşı hareket).
 * Lot bakiyesi hareket toplamıdır; negatif stok ve tahsisli adedin altına düşme yasaktır. İptal veya tamamlanmış iş emrinin çıkışı yapılmamış
 * tahsisi kullanılabilir adede geri sayılır. Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir; kilit sırası iş emri → lot → tahsis.
 */
