import { hit,searchRows } from '../../core/search.js';
import { QUALITY_PERMISSIONS as P } from './policies.js';
const WORK='JOIN production.work_orders w ON w.id=n.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id';
const LEFT=WORK.replaceAll('JOIN','LEFT JOIN');
const cancelled=row=>row.status==='cancelled'&&'iptal';
const short=text=>text&&text.length>90?text.slice(0,90)+'…':text;
// Kalite kayıtlarında arama (K-135; salt okuma).
export const createQualitySearch=db=>Object.freeze({
 nonconformances:async input=>(await searchRows(db,{from:`quality.nonconformances n ${WORK}`,id:'n.id',head:'n.number',select:'w.number AS work_order_number,l.part_no,n.description,n.status',
  texts:['n.description','w.number','l.part_no','l.lot_no','c.code']},input)).map(row=>hit(row,row.work_order_number,row.part_no,short(row.description))),
 correctiveActions:async input=>(await searchRows(db,{from:`quality.corrective_actions a LEFT JOIN quality.nonconformances n ON n.id=a.nonconformance_id ${LEFT}`,id:'a.id',head:'a.number',select:'a.title,a.status',
  texts:['a.title','n.number','w.number','l.part_no','c.code']},input)).map(row=>hit(row,short(row.title),cancelled(row))),
 faiReports:async input=>(await searchRows(db,{from:`quality.fai_reports n ${WORK}`,id:'n.id',head:'n.number',select:'w.number AS work_order_number,l.part_no,n.status',texts:['w.number','l.part_no','c.code']},input))
  .map(row=>hit(row,row.work_order_number,row.part_no,cancelled(row))),
 // Yayımlanmamış doküman yalnız hazırlayan / onaylayanlara görünür (listedeki kuralla aynı).
 documents:async(input,permissions)=>{
  const editor=[P.documentsCreate,P.documentsRelease,P.documentsObsolete].some(code=>permissions.includes(code));
  return (await searchRows(db,{from:`quality.documents d LEFT JOIN sales.customers c ON c.id=d.customer_id LEFT JOIN accounting.parties pa ON pa.id=c.party_id
   LEFT JOIN production.part_revisions x ON x.id=d.part_revision_id LEFT JOIN production.parts p ON p.id=x.part_id`,id:'d.id',head:'d.code',select:'d.title,d.status',
   where:editor?'true':`EXISTS (SELECT 1 FROM quality.document_revisions r WHERE r.document_id=d.id AND r.status='released')`,texts:['d.title','d.issuer','p.part_no','c.code','pa.legal_name']},input))
   .map(row=>hit(row,short(row.title),row.status==='obsolete'&&'yürürlükten kalktı'));
 },
 audits:async input=>(await searchRows(db,{from:'quality.audits a LEFT JOIN system.staff st ON st.id=a.auditor_staff_id',id:'a.id',head:'a.number',select:'a.scope,a.organization,a.status',
  texts:['a.scope','a.organization','a.auditor_name','st.full_name']},input)).map(row=>hit(row,row.organization,short(row.scope),cancelled(row))),
 complaints:async input=>(await searchRows(db,{from:'quality.customer_complaints k JOIN sales.customers c ON c.id=k.customer_id JOIN accounting.parties pa ON pa.id=c.party_id LEFT JOIN production.parts p ON p.id=k.part_id',id:'k.id',head:'k.number',
  select:'c.code,k.description,k.status',texts:['k.description','c.code','pa.legal_name','p.part_no']},input)).map(row=>hit(row,row.code,short(row.description),cancelled(row))),
 risks:async input=>(await searchRows(db,{from:'quality.risks r',id:'r.id',head:'r.number',select:'r.title,r.status',texts:['r.title','r.description']},input)).map(row=>hit(row,short(row.title),cancelled(row))),
 scrap:async input=>(await searchRows(db,{from:`quality.scrap_records s LEFT JOIN quality.nonconformances n ON n.id=s.nonconformance_id ${LEFT} LEFT JOIN stock.lots lt ON lt.id=s.lot_id LEFT JOIN stock.items i ON i.id=lt.item_id`,
  id:'s.id',head:'s.number',select:'COALESCE(l.part_no,i.code) AS what,COALESCE(w.number,lt.gkk_number) AS source,s.status',texts:['n.number','w.number','l.part_no','lt.gkk_number','i.code','i.name']},input))
  .map(row=>hit(row,row.what,row.source,cancelled(row))),
});
