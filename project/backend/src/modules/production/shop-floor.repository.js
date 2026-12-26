// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// LIKE kaçışı.
import { likePattern } from '../../core/validation.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Adım durumu: tür, tezgâh grubu, föy ölçüm oranı, kayıt toplamları ve son ayar. Sevkiyat adımının sağlam adedi sevk edilen adettir (Adım 12).
// Dış proses / fason adımı (K-077, B05): GKK kabulü sağlam, ret hatalı sayılır; gönderilip henüz GKK kararı verilmemiş adet (external_open) ayrıca döner.
// Yarı mamul depo (K-078, K-088): GKK kabulünden depodan üretime verilen adet (external_forwarded); sonraki adım yalnız onu kullanır.
const OPERATION_STATE=`op.id::text AS id,op.work_order_id::text AS work_order_id,op.step_no,op.status,op.execution,op.first_piece_required,op.first_piece_waived,op.first_articles_join,
 op.machine_group_id::text AS machine_group_id,mg.name AS machine_group_name,COALESCE(sms.machine_id,op.machine_id)::text AS machine_id,pm.code AS planned_machine_code,
 op.description,op.document_no,op.planned_quantity::text AS planned_quantity,op.notes,op.started_at,op.completed_at,op.short_close_reason,sts.full_name AS started_by_name,cps.full_name AS completed_by_name,
 ot.code AS type_code,ot.category,COALESCE(ot.requires_machine_group,false) AS requires_machine_group,COALESCE(ot.name,pt.name) AS type_name,
 sh.measurement_ratio::text AS sheet_ratio,
 (COALESCE(e.good,0)+CASE WHEN ot.code='shipping' THEN COALESCE(sv.shipped,0) ELSE 0 END+COALESCE(xr.accepted,0))::text AS good_entries,COALESCE(sv.shipped,0)::text AS shipped_quantity,(COALESCE(e.nc,0)+COALESCE(xr.rejected,0))::text AS nc_entries,COALESCE(e.extra,0)::text AS extra_entries,
 op.process_type_id::text AS process_type_id,op.process_standard,COALESCE(xd.sent,0)::text AS external_sent,COALESCE(xr.accepted,0)::text AS external_accepted,
 COALESCE(xr.rejected,0)::text AS external_rejected,COALESCE(xw.forwarded,0)::text AS external_forwarded,COALESCE(xd.lost,0)::text AS external_lost,(COALESCE(xd.sent,0)-COALESCE(xd.lost,0)-COALESCE(xr.accepted,0)-COALESCE(xr.rejected,0))::text AS external_open,COALESCE(e.pending,0)::int AS pending_entries,COALESCE(e.active,0)::int AS entry_count,
 ls.id::text AS last_setup_id,ls.setup_no AS last_setup_no,ls.first_piece_status AS last_first_piece,lm.code AS last_machine_code,
 COALESCE(ps.pending,0)::int AS pending_setups,op.skipped,sk.skip_request`;
// Planlanan tezgâh (pm): planlamada elle sıraya konmuş planlı adımda o tezgâh (K-108), yoksa iş emri planındaki tezgâh. Atölyede farklı tezgâh seçmek gerekçe ister.
const OPERATION_FROM=`production.work_order_operations op LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id LEFT JOIN system.machine_groups mg ON mg.id=op.machine_group_id
 LEFT JOIN production.schedule_slots ssl ON ssl.operation_id=op.id AND op.status='planned' LEFT JOIN production.machine_schedules sms ON sms.id=ssl.schedule_id
 LEFT JOIN system.machines pm ON pm.id=COALESCE(sms.machine_id,op.machine_id) LEFT JOIN production.work_order_operation_sheets sh ON sh.operation_id=op.id
 LEFT JOIN system.staff sts ON sts.id=op.started_by_staff_id LEFT JOIN system.staff cps ON cps.id=op.completed_by_staff_id
 LEFT JOIN LATERAL (SELECT sum(x.good_quantity) FILTER (WHERE x.check_status<>'cancelled') AS good,sum(x.nonconforming_quantity) FILTER (WHERE x.check_status<>'cancelled') AS nc,
  sum(x.extra_quantity) FILTER (WHERE x.check_status<>'cancelled') AS extra,
  count(*) FILTER (WHERE x.check_status='pending') AS pending,count(*) FILTER (WHERE x.check_status<>'cancelled') AS active
  FROM production.operation_entries x WHERE x.operation_id=op.id) e ON true
 LEFT JOIN LATERAL (SELECT s.id,s.setup_no,s.first_piece_status,s.machine_id FROM production.operation_setups s WHERE s.operation_id=op.id ORDER BY s.setup_no DESC LIMIT 1) ls ON true
 LEFT JOIN system.machines lm ON lm.id=ls.machine_id
 LEFT JOIN LATERAL (SELECT count(*) AS pending FROM production.operation_setups s WHERE s.operation_id=op.id AND s.first_piece_status='pending') ps ON true
 LEFT JOIN LATERAL (SELECT sum(sh2.quantity) AS shipped FROM sales.shipments sh2 WHERE sh2.work_order_id=op.work_order_id AND sh2.status='shipped') sv ON true
 LEFT JOIN LATERAL (SELECT sum(d.quantity) AS sent,sum(d.lost_quantity) AS lost FROM external.dispatches d WHERE d.operation_id=op.id AND d.status<>'cancelled') xd ON true
 LEFT JOIN LATERAL (SELECT sum(r.accepted_quantity) AS accepted,sum(r.rejected_quantity) AS rejected FROM external.receipts r JOIN external.dispatches d ON d.id=r.dispatch_id
  WHERE d.operation_id=op.id AND r.status='decided') xr ON true
 LEFT JOIN LATERAL (SELECT jsonb_build_object('id',q.id::text,'version',q.version,'status',q.status,'reason',q.reason,'requested_at',q.created_at,'requested_by_name',qs.full_name,
  'decided_at',q.decided_at,'decided_by_name',COALESCE(qu.full_name,qw.full_name),'decision_note',q.decision_note) AS skip_request FROM production.operation_skip_requests q
  JOIN system.staff qs ON qs.id=q.requested_by_staff_id LEFT JOIN system.users qu ON qu.id=q.decided_by LEFT JOIN system.staff qw ON qw.id=q.withdrawn_by_staff_id
  WHERE q.operation_id=op.id ORDER BY q.id DESC LIMIT 1) sk ON true
 LEFT JOIN LATERAL (SELECT sum(y.issued_quantity+y.rejected_quantity) AS forwarded FROM stock.wip_lots y WHERE y.operation_id=op.id) xw ON true`;
// İş emri başlığı (atölye: fiyat ve müşteri adı yok; müşteri kodu var).
const WORK_ORDER_HEAD=`w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,w.measurement_ratio::text AS measurement_ratio,w.is_urgent,w.urgent_note,
 w.first_article_required,w.completed_at,w.completed_quantity::text AS completed_quantity,w.version,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,l.material_grade,l.material_standard,l.material_size,
 to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,c.code AS customer_code,
 COALESCE((SELECT pc.is_critical FROM production.parts pc WHERE pc.id=l.part_id),false) AS part_critical`;
const WORK_ORDER_FROM=`production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id`;
// Atölye veri erişimi: adım durumu, ayar, adet kaydı, kayıt iptali; iş emri kilidi tüm atölye komutlarını sıraya koyar.
export function createShopFloorRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const one=rows=>rows[0]??null;
 return {
  transaction:work=>db.transaction(work),
  audit:(entry,transaction)=>appendAudit(transaction,entry),
  // Bir kaydın iş emri (kilitlemeden önce bulmak için). kind: operation | setup | entry | nonconformance.
  async workOrderOf(kind,id,transaction) {
   const sql={operation:`SELECT work_order_id::text AS id FROM production.work_order_operations WHERE id=CAST(:id AS bigint)`,
    setup:`SELECT op.work_order_id::text AS id FROM production.operation_setups s JOIN production.work_order_operations op ON op.id=s.operation_id WHERE s.id=CAST(:id AS bigint)`,
    entry:`SELECT op.work_order_id::text AS id FROM production.operation_entries e JOIN production.work_order_operations op ON op.id=e.operation_id WHERE e.id=CAST(:id AS bigint)`,
    skip:`SELECT work_order_id::text AS id FROM production.operation_skip_requests WHERE id=CAST(:id AS bigint)`,
    nonconformance:`SELECT work_order_id::text AS id FROM quality.nonconformances WHERE id=CAST(:id AS bigint)`}[kind];
   return one(await query(sql,{id},transaction))?.id??null;
  },
  // İş emri satırını kilitler ve başlığı döner.
  async lockWorkOrder(id,transaction) {
   await write('SELECT id FROM production.work_orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   return one(await query(`SELECT ${WORK_ORDER_HEAD} FROM ${WORK_ORDER_FROM} WHERE w.id=CAST(:id AS bigint)`,{id},transaction));
  },
  // Kalite blokajı (K-121): iş emri başına sevk edilecek parçalardaki etkin blokaj adedi.
  shippingHolds:(workOrderIds,transaction)=>workOrderIds.length?query(`SELECT work_order_id::text AS id,sum(quantity)::text AS quantity FROM quality.quality_holds
   WHERE target_type='shipping' AND status='active' AND work_order_id IN (:workOrderIds) GROUP BY work_order_id`,{workOrderIds},transaction):Promise.resolve([]),
  // Bitmiş ürün deposu (K-132): iş emrine çekilen (onaylı) ve iş emrinden depoya giren (geri alınan ve hatalı bulunan hariç) adet.
  finishedTotals:(ids,transaction)=>ids.length?query(`SELECT w.id::text AS id,COALESCE((SELECT sum(q.quantity) FROM stock.finished_requests q WHERE q.work_order_id=w.id AND q.status='approved'),0)::text AS received,
   COALESCE((SELECT sum(f.quantity-f.rejected_quantity) FROM stock.finished_lots f WHERE f.work_order_id=w.id AND f.cancelled_at IS NULL),0)::text AS stored
   FROM production.work_orders w WHERE w.id IN (:ids)`,{ids},transaction):Promise.resolve([]),
  workOrderHead:(id,transaction)=>query(`SELECT ${WORK_ORDER_HEAD} FROM ${WORK_ORDER_FROM} WHERE w.id=CAST(:id AS bigint)`,{id},transaction).then(one),
  // İş emirlerinin adım durumları (sıralı).
  // Depo (K-081): iş emrinin çıkışı tamamlanmamış etkin malzeme tahsisi sayısı (stock şeması; salt okuma).
  unissuedMaterials:(workOrderId,transaction)=>query(`SELECT count(*)::int AS n FROM stock.reservations WHERE work_order_id=CAST(:workOrderId AS bigint)
   AND status='active' AND issued_quantity<quantity`,{workOrderId},transaction).then(rows=>rows[0].n),
  operationStates:(workOrderIds,transaction)=>workOrderIds.length?query(`SELECT ${OPERATION_STATE} FROM ${OPERATION_FROM} WHERE op.work_order_id IN (:workOrderIds)
   ORDER BY op.work_order_id,op.step_no`,{workOrderIds},transaction).then(rows=>rows.map(r=>({...r,started_at:iso(r.started_at),completed_at:iso(r.completed_at)}))):Promise.resolve([]),
  // Atölye panosu: üretimdeki iş emirleri (acil önce, sonra termin); isteğe bağlı tezgâh grubu ve arama.
  async board({machineGroupId,q,offset=0},transaction) {
   const where=[`w.status='released'`],replacements={};
   if(machineGroupId){where.push(`EXISTS (SELECT 1 FROM production.work_order_operations x WHERE x.work_order_id=w.id AND x.status<>'completed' AND x.machine_group_id=CAST(:group AS bigint))`);replacements.group=machineGroupId;}
   if(q){where.push('(w.number ILIKE :q OR l.part_no ILIKE :q OR l.lot_no ILIKE :q OR c.code ILIKE :q)');replacements.q=likePattern(q);}
   return query(`SELECT ${WORK_ORDER_HEAD} FROM ${WORK_ORDER_FROM} WHERE ${where.join(' AND ')}
    ORDER BY w.is_urgent DESC,COALESCE(l.due_date,o.due_date) ASC NULLS LAST,w.number LIMIT 101 OFFSET :offset`,{...replacements,offset},transaction);
  },
  // Adımın föyü ve ölçüleri.
  sheet:(operationId,transaction)=>query(`SELECT sequence_label,fixture_no,vise_no,cam_program_no,cam_program_revision,cycle_minutes::text AS cycle_minutes,
   setup_minutes::text AS setup_minutes,raw_material_size,measurement_ratio::text AS measurement_ratio,notes,sub_operations,tools
   FROM production.work_order_operation_sheets WHERE operation_id=CAST(:operationId AS bigint)`,{operationId},transaction).then(one),
  characteristics:(operationIds,transaction)=>operationIds.length?query(`SELECT id::text AS id,operation_id::text AS operation_id,sort_order,balloon_no,description,kind,
   nominal::text AS nominal,lower_limit::text AS lower_limit,upper_limit::text AS upper_limit,unit,instrument,is_key,key_interval FROM production.work_order_characteristics
   WHERE operation_id IN (:operationIds) ORDER BY operation_id,sort_order`,{operationIds},transaction):Promise.resolve([]),
  // Ayarlar ve adet kayıtları (kişi adlarıyla).
  setups:(operationIds,transaction)=>operationIds.length?query(`SELECT s.id::text AS id,s.operation_id::text AS operation_id,s.setup_no,s.machine_id::text AS machine_id,m.code AS machine_code,
   s.reason,s.started_at,st.full_name AS started_by_name,s.first_piece_status,s.decided_at,ds.full_name AS decided_by_name,s.decision_note
   FROM production.operation_setups s LEFT JOIN system.machines m ON m.id=s.machine_id JOIN system.staff st ON st.id=s.started_by_staff_id
   LEFT JOIN system.staff ds ON ds.id=s.decided_by_staff_id WHERE s.operation_id IN (:operationIds) ORDER BY s.operation_id,s.setup_no`,{operationIds},transaction)
   .then(rows=>rows.map(r=>({...r,started_at:iso(r.started_at),decided_at:iso(r.decided_at)}))):Promise.resolve([]),
  entries:(operationIds,transaction)=>operationIds.length?query(`SELECT e.id::text AS id,e.operation_id::text AS operation_id,e.setup_id::text AS setup_id,e.entry_no,
   e.performed_by_staff_id::text AS performed_by_staff_id,ps.full_name AS performed_by_name,e.recorded_at,e.good_quantity::text AS good_quantity,
   e.nonconforming_quantity::text AS nonconforming_quantity,e.extra_quantity::text AS extra_quantity,e.notes,e.check_status,e.checked_at,cs.full_name AS checked_by_name,e.cancelled_at,cu.full_name AS cancelled_by_name,e.cancel_reason
   FROM production.operation_entries e JOIN system.staff ps ON ps.id=e.performed_by_staff_id LEFT JOIN system.staff cs ON cs.id=e.checked_by_staff_id
   LEFT JOIN system.users cu ON cu.id=e.cancelled_by WHERE e.operation_id IN (:operationIds) ORDER BY e.operation_id,e.entry_no`,{operationIds},transaction)
   .then(rows=>rows.map(r=>({...r,recorded_at:iso(r.recorded_at),checked_at:iso(r.checked_at),cancelled_at:iso(r.cancelled_at)}))):Promise.resolve([]),
  setup:(id,transaction)=>query(`SELECT id::text AS id,operation_id::text AS operation_id,setup_no,first_piece_status FROM production.operation_setups WHERE id=CAST(:id AS bigint)`,
   {id},transaction).then(one),
  entry:(id,transaction)=>query(`SELECT id::text AS id,operation_id::text AS operation_id,entry_no,performed_by_staff_id::text AS performed_by_staff_id,good_quantity::text AS good_quantity,
   nonconforming_quantity::text AS nonconforming_quantity,extra_quantity::text AS extra_quantity,check_status FROM production.operation_entries WHERE id=CAST(:id AS bigint)`,{id},transaction).then(one),
  // Makine (atölyede seçilen).
  machine:(id,transaction)=>query(`SELECT id::text AS id,code,kind,active,machine_group_id::text AS machine_group_id FROM system.machines WHERE id=CAST(:id AS bigint)`,{id},transaction).then(one),
  // Seçilebilecek makineler: etkin tezgâhlar (grup verilmişse o grup).
  machines:(groupId,transaction)=>query(`SELECT id::text AS id,code,name,machine_group_id::text AS machine_group_id FROM system.machines
   WHERE active AND kind='machine' ${groupId?'AND machine_group_id=CAST(:groupId AS bigint)':''} ORDER BY code`,{groupId},transaction),
  // Komutlar.
  async startOperation(id,{staffId,firstPiece,actorId},transaction) {
   await write(`UPDATE production.work_order_operations SET status='started',started_at=now(),started_by_staff_id=CAST(:staffId AS bigint),first_piece_required=:firstPiece,
    version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='planned' RETURNING id`,{id,staffId,firstPiece,actorId},transaction);
  },
  async completeOperation(id,{staffId,reason,actorId},transaction) {
   await write(`UPDATE production.work_order_operations SET status='completed',completed_at=now(),completed_by_staff_id=CAST(:staffId AS bigint),short_close_reason=:reason,
    version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='started' RETURNING id`,{id,staffId,reason,actorId},transaction);
  },
  async completeWorkOrder(id,{quantity,actorId},transaction) {
   await write(`UPDATE production.work_orders SET status='completed',completed_at=now(),completed_quantity=CAST(:quantity AS numeric),version=version+1,updated_at=now(),
    updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='released' RETURNING id`,{id,quantity,actorId},transaction);
  },
  async insertSetup(operationId,{machineId,reason,staffId,firstPieceStatus,actorId},transaction) {
   const [row]=await write(`INSERT INTO production.operation_setups(created_by,updated_by,operation_id,setup_no,machine_id,reason,started_by_staff_id,first_piece_status)
    SELECT :actorId,:actorId,CAST(:operationId AS bigint),COALESCE(max(setup_no),0)+1,CAST(:machineId AS bigint),:reason,CAST(:staffId AS bigint),:firstPieceStatus
    FROM production.operation_setups WHERE operation_id=CAST(:operationId AS bigint) RETURNING id::text AS id,setup_no`,
    {operationId,machineId,reason,staffId,firstPieceStatus,actorId},transaction);
   return row;
  },
  async decideSetup(id,{status,staffId,note,actorId},transaction) {
   await write(`UPDATE production.operation_setups SET first_piece_status=:status,decided_at=now(),decided_by_staff_id=CAST(:staffId AS bigint),decision_note=:note,
    version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND first_piece_status='pending' RETURNING id`,{id,status,staffId,note,actorId},transaction);
  },
  async insertEntry(operationId,{setupId,staffId,good,nonconforming,extra='0',notes,approved,actorId},transaction) {
   const [row]=await write(`INSERT INTO production.operation_entries(created_by,updated_by,operation_id,setup_id,entry_no,performed_by_staff_id,good_quantity,nonconforming_quantity,extra_quantity,
    notes,check_status,checked_at,checked_by_staff_id)
    SELECT :actorId,:actorId,CAST(:operationId AS bigint),CAST(:setupId AS bigint),COALESCE(max(entry_no),0)+1,CAST(:staffId AS bigint),CAST(:good AS numeric),
     CAST(:nonconforming AS numeric),CAST(:extra AS numeric),:notes,CASE WHEN :approved THEN 'approved' ELSE 'pending' END,CASE WHEN :approved THEN now() END,
     CASE WHEN :approved THEN CAST(:staffId AS bigint) END
    FROM production.operation_entries WHERE operation_id=CAST(:operationId AS bigint) RETURNING id::text AS id,entry_no`,
    {operationId,setupId,staffId,good,nonconforming,extra,notes,approved,actorId},transaction);
   return row;
  },
  async approveEntry(id,{staffId,actorId},transaction) {
   await write(`UPDATE production.operation_entries SET check_status='approved',checked_at=now(),checked_by_staff_id=CAST(:staffId AS bigint),version=version+1,updated_at=now(),
    updated_by=:actorId WHERE id=CAST(:id AS bigint) AND check_status='pending' RETURNING id`,{id,staffId,actorId},transaction);
  },
  async cancelEntry(id,{reason,actorId},transaction) {
   await write(`UPDATE production.operation_entries SET check_status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),
    updated_by=:actorId WHERE id=CAST(:id AS bigint) AND check_status<>'cancelled' RETURNING id`,{id,reason,actorId},transaction);
  },
  // Kalite kutusu: kontrol bekleyen kayıtlar ve ilk parça kararı bekleyen ayarlar (üretimdeki iş emirleri).
  pendingEntries:(transaction,offset=0)=>query(`SELECT e.id::text AS id,e.entry_no,e.operation_id::text AS operation_id,op.step_no,COALESCE(ot.name,pt.name) AS operation_name,
   w.id::text AS work_order_id,w.number AS work_order_number,l.part_no,ps.full_name AS performed_by_name,e.performed_by_staff_id::text AS performed_by_staff_id,
   e.good_quantity::text AS good_quantity,e.nonconforming_quantity::text AS nonconforming_quantity,e.recorded_at
   FROM production.operation_entries e JOIN production.work_order_operations op ON op.id=e.operation_id JOIN production.work_orders w ON w.id=op.work_order_id
   JOIN sales.order_lines l ON l.id=w.order_line_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
   JOIN system.staff ps ON ps.id=e.performed_by_staff_id WHERE e.check_status='pending' AND w.status='released' ORDER BY e.recorded_at,e.id LIMIT 201 OFFSET :offset`,{offset},transaction)
   .then(rows=>rows.map(r=>({...r,recorded_at:iso(r.recorded_at)}))),
  pendingSetups:(transaction,offset=0)=>query(`SELECT s.id::text AS id,s.setup_no,s.operation_id::text AS operation_id,op.step_no,COALESCE(ot.name,pt.name) AS operation_name,
   w.id::text AS work_order_id,w.number AS work_order_number,l.part_no,m.code AS machine_code,pm.code AS planned_machine_code,s.reason,st.full_name AS started_by_name,s.started_at,
   (SELECT count(*)::int FROM quality.measurements q WHERE q.setup_id=s.id) AS measurement_count,
   (SELECT count(*)::int FROM quality.measurements q WHERE q.setup_id=s.id AND q.result='fail') AS failed_count
   FROM production.operation_setups s JOIN production.work_order_operations op ON op.id=s.operation_id JOIN production.work_orders w ON w.id=op.work_order_id
   JOIN sales.order_lines l ON l.id=w.order_line_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
   LEFT JOIN system.machines m ON m.id=s.machine_id LEFT JOIN system.machines pm ON pm.id=op.machine_id JOIN system.staff st ON st.id=s.started_by_staff_id
   WHERE s.first_piece_status='pending' AND w.status='released' ORDER BY s.started_at,s.id LIMIT 201 OFFSET :offset`,{offset},transaction).then(rows=>rows.map(r=>({...r,started_at:iso(r.started_at)}))),
  // Adım atlama (K-136).
  // Adıma bağlı iptal edilmemiş satın alma siparişi kalemi var mı?
  linkedPurchase:(operationId,transaction)=>query(`SELECT count(*)::int AS n FROM purchasing.order_lines l JOIN purchasing.orders o ON o.id=l.order_id
   WHERE l.operation_id=CAST(:operationId AS bigint) AND o.status<>'cancelled'`,{operationId},transaction).then(rows=>rows[0].n>0),
  // İş emrinde seçilen (etkin) proje yöneticisinin kullanıcı hesabı.
  projectManagerUser:(workOrderId,transaction)=>query(`SELECT s.user_id::text AS id FROM production.work_orders w JOIN system.staff s ON s.id=w.project_manager_id AND s.active
   WHERE w.id=CAST(:workOrderId AS bigint)`,{workOrderId},transaction).then(rows=>one(rows)?.id??null),
  async insertSkip({workOrderId,operationId,stepNo,stepName,reason,staffId,actorId},transaction) {
   const [row]=await write(`INSERT INTO production.operation_skip_requests(created_by,updated_by,work_order_id,operation_id,step_no,step_name,reason,requested_by_staff_id)
    VALUES(:actorId,:actorId,CAST(:workOrderId AS bigint),CAST(:operationId AS bigint),:stepNo,:stepName,:reason,CAST(:staffId AS bigint)) RETURNING id::text AS id`,
    {workOrderId,operationId,stepNo,stepName,reason,staffId,actorId},transaction);
   return row;
  },
  skip:(id,transaction)=>query(`SELECT id::text AS id,operation_id::text AS operation_id,step_no,step_name,reason,status,version FROM production.operation_skip_requests WHERE id=CAST(:id AS bigint)`,
   {id},transaction).then(one),
  async closeSkip(id,{status,note=null,staffId=null,actorId},transaction) {
   await write(`UPDATE production.operation_skip_requests SET status=:status,decided_at=now(),decided_by=CASE WHEN :status = 'withdrawn' THEN NULL ELSE CAST(:actorId AS bigint) END,
    withdrawn_by_staff_id=CAST(:staffId AS bigint),decision_note=:note,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='pending' RETURNING id`,
    {id,status,note,staffId,actorId},transaction);
  },
  // Atlanan adım bitmiş sayılır; başlama ve bitiş zamanı onay anıdır, personel yazılmaz.
  async skipOperation(id,{actorId},transaction) {
   await write(`UPDATE production.work_order_operations SET status='completed',skipped=true,started_at=now(),completed_at=now(),version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND status='planned' RETURNING id`,{id,actorId},transaction);
  },
  // Karar bekleyen istekler (üretimdeki iş emirleri).
  pendingSkips:(transaction,{workOrderId=null,offset=0}={})=>query(`SELECT q.id::text AS id,q.version,q.step_no,q.step_name,q.reason,q.created_at AS requested_at,s.full_name AS requested_by_name,
   w.id::text AS work_order_id,w.number AS work_order_number,l.part_no,l.description AS part_name,pm.full_name AS project_manager_name,mu.id::text AS project_manager_user_id FROM production.operation_skip_requests q JOIN system.staff s ON s.id=q.requested_by_staff_id
   JOIN production.work_orders w ON w.id=q.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id JOIN production.work_order_operations op ON op.id=q.operation_id
   LEFT JOIN system.staff pm ON pm.id=w.project_manager_id AND pm.active LEFT JOIN system.users mu ON mu.id=pm.user_id AND mu.active
   WHERE q.status='pending' AND w.status='released' AND op.status='planned' ${workOrderId?'AND w.id=CAST(:workOrderId AS bigint)':''} ORDER BY q.id LIMIT 101 OFFSET :offset`,{workOrderId,offset},transaction)
   .then(rows=>rows.map(r=>({...r,requested_at:iso(r.requested_at)}))),
  // Herhangi bir adımı başlamış iş emirleri (iptal kısıtı).
  startedWorkOrders:(workOrderIds,transaction)=>workOrderIds.length?query(`SELECT DISTINCT work_order_id::text AS id FROM production.work_order_operations
   WHERE work_order_id IN (:workOrderIds) AND status<>'planned' AND NOT skipped`,{workOrderIds},transaction):Promise.resolve([]),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / atölye repository (Adım 11). Tablolar: work_order_operations (durum), operation_setups (ayar ve
 * ilk parça), operation_entries (adet kaydı). Bütün atölye komutları önce iş emri satırını kilitler (FOR UPDATE); böylece aynı
 * iş emrinde eşzamanlı kayıtlar sırayla işlenir ve kısmi aktarım sınırı aşılamaz. Kayıt numaraları (setup_no, entry_no) bu kilit
 * altında max+1 ile verilir. quality şemasındaki tablolar yalnız okunur (kalite kutusu sayaçları); yazma quality modülündedir.
 */
