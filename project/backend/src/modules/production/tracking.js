// Sorgu türü.
import { QueryTypes } from 'sequelize';
// Ortak doğrulama.
import { likePattern } from '../../core/validation.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';

// Üretim / Parça Takip Tablosu: her iş emri bir satır; hücreler iş emri adımlarından, kalite ölçümlerinden ve sevkiyatlardan türetilir.
// Dış proses firması gönderimlerden (iptal hariç), malzemenin alındığı firma ve GKK no iş emrine tahsis edilen depo lotlarından gelir.
// CMM programlama hücresi parça revizyonunun geçerli CMM programlarından (K-119); fatura modülü gelene kadar o hücre null döner (ekranda "—").
const STATUSES=Object.freeze({open:`w.status IN ('planned','released')`,completed:`w.status='completed'`,all:`w.status<>'cancelled'`});
const WORK_ORDERS_SQL=where=>`SELECT w.id::text AS id,w.number,w.status,w.is_urgent,w.quantity::text AS quantity,w.released_at,w.completed_at,
 o.customer_po,o.work_order_number,c.code AS customer_code,pa.legal_name AS customer_name,l.part_no,l.description AS part_name,l.drawing_revision,
 l.material_grade,l.material_standard,l.material_size,to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,
 count(*) OVER() AS total
 FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
 JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id
 WHERE ${where} ORDER BY w.is_urgent DESC,COALESCE(l.due_date,o.due_date) NULLS LAST,w.number LIMIT :limit OFFSET :offset`;
const OPERATIONS_SQL=`SELECT op.id::text AS id,op.work_order_id::text AS work_order_id,op.step_no,op.status,op.skipped,op.execution,op.started_at,op.completed_at,
 ot.code,ot.category,COALESCE(ot.name,pt.name) AS name,pm.code AS planned_machine,
 -- Dış proses aşaması: siparişte bu proses için yazılan aşama, yoksa proses türünün varsayılan aşaması.
 CASE WHEN op.process_type_id IS NOT NULL THEN COALESCE((SELECT x.stage FROM sales.order_line_processes x JOIN production.work_orders w2 ON w2.order_line_id=x.order_line_id
  WHERE w2.id=op.work_order_id AND x.process_type_id=op.process_type_id ORDER BY x.sort_order LIMIT 1),pt.default_stage) END AS process_stage,
 sts.full_name AS started_by,
 (SELECT json_agg(json_build_object('machine',m.code,'first_piece',s.first_piece_status,'decided_at',s.decided_at) ORDER BY s.setup_no)
  FROM production.operation_setups s LEFT JOIN system.machines m ON m.id=s.machine_id WHERE s.operation_id=op.id) AS setups,
 (SELECT json_agg(DISTINCT st.full_name) FROM production.operation_entries e JOIN system.staff st ON st.id=e.performed_by_staff_id
  WHERE e.operation_id=op.id AND e.check_status<>'cancelled') AS performers,
 (SELECT count(*)::int FROM quality.measurements q WHERE q.operation_id=op.id) AS measurements,
 (SELECT json_agg(DISTINCT sp.legal_name) FROM external.dispatches d JOIN purchasing.suppliers s ON s.id=d.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
  WHERE d.operation_id=op.id AND d.status<>'cancelled') AS suppliers
 FROM production.work_order_operations op LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id LEFT JOIN system.machines pm ON pm.id=op.machine_id
 LEFT JOIN system.staff sts ON sts.id=op.started_by_staff_id
 WHERE op.work_order_id IN (:ids) ORDER BY op.work_order_id,op.step_no`;
const SHIPMENTS_SQL=`SELECT work_order_id::text AS work_order_id,status,quantity::text AS quantity,inspection_result,inspected_on::text AS inspected_on,shipped_on::text AS shipped_on
 FROM sales.shipments WHERE work_order_id IN (:ids) AND status<>'cancelled' ORDER BY id`;

// İş emrine tahsis edilen lotlar (çıkışı yapılmadan iptal edilen tahsis hariç): GKK no ve malzemenin alındığı firma.
const LOTS_SQL=`SELECT DISTINCT r.work_order_id::text AS work_order_id,l.gkk_number,sp.legal_name AS supplier
 FROM stock.reservations r JOIN stock.lots l ON l.id=r.lot_id LEFT JOIN purchasing.suppliers s ON s.id=l.supplier_id LEFT JOIN accounting.parties sp ON sp.id=s.party_id
 WHERE r.work_order_id IN (:ids) AND (r.status<>'released' OR r.issued_quantity>0)`;

const iso=value=>value?new Date(value).toISOString():null;
const unique=list=>[...new Set(list.filter(Boolean))];
// Birden çok değer virgülle; hiç yoksa null.
const joined=list=>unique(list).join(', ')||null;
const GKK=['raw_material_inspection','incoming_inspection'], MATERIAL=['raw_material_order','part_order'];
const isCmm=op=>/cmm/i.test(op.name??'');
// Tek adımın durumu.
const stepState=op=>op.skipped?'skipped':op.status==='completed'?'done':op.status==='planned'?'pending':'active';
// Adım kümesinin durumu: yok (null) / bekliyor / devam ediyor / tamamlandı; başlangıç en erken başlama, bitiş hepsi bitince en geç bitiş.
// steps: kümedeki her adım sırasıyla (ad, durum); bölümde birden çok adım varsa ekranda her biri kendi rengiyle gösterilir (1. op yeşil, 2. op sarı).
function stepCell(ops,extra={}) {
 if(!ops.length) return null;
 const done=ops.every(op=>op.status==='completed'), started=ops.some(op=>op.status!=='planned');
 return {state:ops.every(op=>op.skipped)?'skipped':done?'done':started?'active':'pending',start:iso(ops.map(op=>op.started_at).filter(Boolean).sort()[0]),
  end:done?iso(ops.map(op=>op.completed_at).filter(Boolean).sort().at(-1)):null,names:unique(ops.map(op=>op.name)),
  by:unique(ops.flatMap(op=>[op.started_by,...(op.performers??[])])),steps:ops.map(op=>({step_no:op.step_no,name:op.name,state:stepState(op)})),...extra};
}
// Bir iş emrinin takip satırı (adımlar step_no sıralı). lots: tahsisli depo lotları ({gkk_number, supplier}); programs: geçerli CMM programları.
export function trackingRow(wo,ops,shipments,lots=[],programs=[]) {
 const machining=ops.filter(op=>op.category==='machining'&&op.execution!=='purchase');
 const firstMachining=machining.length?Math.min(...machining.map(op=>op.step_no)):Infinity;
 const external=ops.filter(op=>op.execution==='external_process');
 const inspections=ops.filter(op=>op.category==='inspection');
 const setups=machining.flatMap(op=>op.setups??[]);
 // İlk kontrol: ilk ürün kontrolü adımı varsa o; yoksa CNC ayarlarının ilk parça kararları.
 const fai=inspections.filter(op=>op.code==='first_article_inspection');
 const firstPieces=setups.filter(s=>s.first_piece&&s.first_piece!=='not_required');
 const firstCheck=fai.length?stepCell(fai):firstPieces.length?{state:firstPieces.some(s=>s.first_piece==='pending')?'active':firstPieces.some(s=>s.first_piece==='rejected')&&!firstPieces.some(s=>s.first_piece==='approved')?'rejected':'done',
  start:null,end:iso(firstPieces.map(s=>s.decided_at).filter(Boolean).sort().at(-1)),names:['İlk parça'],by:[]}:null;
 const shipped=shipments.filter(s=>s.status==='shipped'), shippedQty=shipped.reduce((sum,s)=>sum+Number(s.quantity),0);
 const inspected=shipments.filter(s=>s.inspection_result);
 // Hücre adımı yoksa ama tahsisli lot varsa (malzeme depodan verildi) hücre lot bilgisiyle tamamlanmış görünür.
 const lotCell=(cell,extra)=>cell?{...cell,...extra}:lots.length?{state:'done',start:null,end:null,names:[],by:[],...extra}:null;
 const viaSuppliers=list=>joined(list.flatMap(op=>op.suppliers??[]));
 // Öncesi / sonrası prosesin aşamasından (sipariş veya proses türü); aşaması olmayan adımda (ör. fason) ilk talaşlı adıma göre sıradan.
 const isPre=op=>op.process_stage?op.process_stage==='pre':op.step_no<firstMachining;
 const pre=external.filter(isPre), post=external.filter(op=>!isPre(op));
 const manual=ops.reduce((sum,op)=>sum+(isCmm(op)?0:Number(op.measurements??0)),0);
 return {id:wo.id,number:wo.number,status:wo.status,is_urgent:wo.is_urgent===true,customer:{code:wo.customer_code,name:wo.customer_name},customer_po:wo.customer_po,
  order_number:wo.work_order_number,part_no:wo.part_no,part_name:wo.part_name??null,revision:wo.drawing_revision??null,quantity:wo.quantity,due_date:wo.due_date??null,
  material:{grade:wo.material_grade??null,standard:wo.material_standard??null,size:wo.material_size??null},
  // Malzeme: sipariş adımının başlaması sipariş tarihi, bitmesi geliş tarihi; alınan firma ve GKK no tahsisli lotlardan.
  material_supply:lotCell(stepCell(ops.filter(op=>MATERIAL.includes(op.code))),{supplier:joined(lots.map(l=>l.supplier))}),
  gkk:lotCell(stepCell(ops.filter(op=>GKK.includes(op.code))),{number:joined(lots.map(l=>l.gkk_number))}),
  pre_process:stepCell(pre,{supplier:viaSuppliers(pre)}),
  machining:stepCell(machining,{machines:unique([...setups.map(s=>s.machine),...machining.map(op=>op.planned_machine)])}),
  first_check:firstCheck,
  mid_check:stepCell(inspections.filter(op=>!op.code&&!isCmm(op))),
  deburring:stepCell(ops.filter(op=>op.code==='deburring')),
  post_process:stepCell(post,{supplier:viaSuppliers(post)}),
  final_check:stepCell(inspections.filter(op=>op.code==='final_inspection')),
  // Program varsa tamam; yoksa ve iş emrinde CMM adımı varsa "program yok" (atölyede CMM adımı başlatılamaz, K-119).
  cmm_programming:programs.length?{state:'done',start:null,end:null,names:programs.map(g=>`${g.program_name} rev. ${g.program_revision}`),by:[]}
   :inspections.some(isCmm)?{state:'missing',start:null,end:null,names:[],by:[]}:null,
  cmm:stepCell(inspections.filter(isCmm)),
  manual_measurement:manual?{state:'done',count:manual}:null,
  inspection:inspected.length?{state:inspected.at(-1).inspection_result==='accepted'?'done':'rejected',end:inspected.at(-1).inspected_on}:null,
  shipping:{state:shippedQty<=0?(shipments.length?'active':'pending'):shippedQty>=Number(wo.quantity)?'done':'partial',shipped:String(shippedQty),
   end:shipped.map(s=>s.shipped_on).filter(Boolean).sort().at(-1)??null},
  invoice:null};
}
// Liste filtresi: q (iş emri, parça, müşteri, PO), status (open | completed | all), urgent, limit/offset.
function filterOf(query) {
 const status=query.status??'open';
 if(!STATUSES[status]) throw new HttpError(400,'INVALID_STATUS');
 const limit=query.limit===undefined?100:Number(query.limit), offset=query.offset===undefined?0:Number(query.offset);
 if(!Number.isInteger(limit)||limit<1||limit>200||!Number.isInteger(offset)||offset<0) throw new HttpError(400,'INVALID_PAGE');
 const q=typeof query.q==='string'?query.q.trim().slice(0,100):'';
 if(query.urgent!==undefined&&!['true','false'].includes(query.urgent)) throw new HttpError(400,'INVALID_URGENT');
 return {status,limit,offset,q,urgent:query.urgent==='true'};
}
export function createTracking(db,{cmmPrograms=null}={}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 return {
  async list(raw={}) {
   const filter=filterOf(raw);
   const where=[STATUSES[filter.status]];
   if(filter.urgent) where.push('w.is_urgent');
   if(filter.q) where.push(`(w.number ILIKE :q OR l.part_no ILIKE :q OR l.description ILIKE :q OR c.code ILIKE :q OR pa.legal_name ILIKE :q OR o.customer_po ILIKE :q)`);
   return db.transaction(async t=>{
    const orders=await query(WORK_ORDERS_SQL(where.join(' AND ')),{limit:filter.limit,offset:filter.offset,q:likePattern(filter.q)},t);
    const ids=orders.map(w=>w.id);
    const [ops,shipments,lots]=ids.length?await Promise.all([query(OPERATIONS_SQL,{ids},t),query(SHIPMENTS_SQL,{ids},t),query(LOTS_SQL,{ids},t)]):[[],[],[]];
    const programs=cmmPrograms?await cmmPrograms.programsForWorkOrders(ids,t):[];
    const by=(list,id)=>list.filter(x=>x.work_order_id===id);
    return {items:orders.map(w=>trackingRow(w,by(ops,w.id),by(shipments,w.id),by(lots,w.id),by(programs,w.id))),total:Number(orders[0]?.total??0),limit:filter.limit,offset:filter.offset};
   });
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / Üretim–Parça Takip Tablosu (firma "İŞ AKIŞ TABLOSU"). GET /production/tracking (production.work-orders.read), salt okuma.
 * Hücre kaynakları: malzeme siparişi (hammadde/parça siparişi adımı), GKK (girdi kontrol adımları), imalat öncesi/sonrası dış proses (ilk talaşlı adımdan
 * önce/sonra gelen dış proses adımları), tezgâh (talaşlı adımlar, ayardaki makineler, operatörler), ilk kontrol (ilk ürün kontrolü veya ilk parça kararları),
 * ara kontrol (sistem kodu olmayan kontrol türleri, CMM hariç), tesviye, son kontrol, CMM ölçümü (adı CMM içeren kontrol), manuel ölçüm (CMM dışı ölçüm sayısı),
 * denetim ve sevk (sevkiyatlar), dış proses firması (gönderimler), alınan firma ve GKK no (tahsisli depo lotları). CMM programlama ve fatura modülleri gelince doldurulur.
 */
