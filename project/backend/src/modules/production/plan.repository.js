// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// İş emri + sipariş/kalem/müşteri bilgisi (kapak ve plan ekranı için). Termin: etkin (kalem, yoksa sipariş).
const PLAN_COLUMNS=`w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,w.version,w.is_urgent,w.method,w.first_article_required,
 w.measurement_ratio::text AS measurement_ratio,w.cam_revision,w.cam_archive,w.design_archive,to_char(w.planned_start_date,'YYYY-MM-DD') AS planned_start_date,
 to_char(w.target_date,'YYYY-MM-DD') AS target_date,w.project_manager_id::text AS project_manager_id,w.production_manager_id::text AS production_manager_id,
 w.quality_manager_id::text AS quality_manager_id,w.planning_engineer_id::text AS planning_engineer_id,
 w.material_ready_confirmed_at,mu.full_name AS material_ready_confirmed_by_name,w.released_at,ru.full_name AS released_by_name,
 w.part_revision_id::text AS part_revision_id,w.order_id::text AS order_id,w.order_line_id::text AS order_line_id,
 o.work_order_number,o.customer_po,o.status AS order_status,to_char(o.due_date,'YYYY-MM-DD') AS order_due_date,
 l.line_no,l.part_no,l.description,l.drawing_revision,l.quantity::text AS line_quantity,l.lot_no,l.material_grade,l.material_size,
 to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,c.code AS customer_code,pa.legal_name AS customer_name,
 COALESCE((SELECT json_agg(json_build_object('process_type_id',x.process_type_id::text,'stage',x.stage) ORDER BY x.sort_order) FROM sales.order_line_processes x
  WHERE x.order_line_id=l.id),'[]'::json) AS line_processes`;
const PLAN_FROM=`production.work_orders w JOIN sales.orders o ON o.id=w.order_id JOIN sales.order_lines l ON l.id=w.order_line_id
 JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id
 LEFT JOIN system.users mu ON mu.id=w.material_ready_confirmed_by LEFT JOIN system.users ru ON ru.id=w.released_by`;
// İşlem sırası satırı (adlar ve föy ile).
const OPERATION_COLUMNS=`op.id::text AS id,op.step_no,op.execution,op.operation_type_id::text AS operation_type_id,ot.name AS operation_type_name,ot.code AS operation_type_code,
 ot.category AS operation_category,ot.requires_machine_group,op.process_type_id::text AS process_type_id,pt.name AS process_type_name,
 op.machine_group_id::text AS machine_group_id,mg.name AS machine_group_name,op.machine_id::text AS machine_id,m.code AS machine_code,
 op.description,op.document_no,op.planned_quantity::text AS planned_quantity,op.notes,op.status,
 (SELECT json_build_object('sequence_label',s.sequence_label,'fixture_no',s.fixture_no,'vise_no',s.vise_no,'cam_program_no',s.cam_program_no,
  'cam_program_revision',s.cam_program_revision,'cycle_minutes',s.cycle_minutes::text,'setup_minutes',s.setup_minutes::text,'raw_material_size',s.raw_material_size,
  'measurement_ratio',s.measurement_ratio::text,'notes',s.notes,'sub_operations',s.sub_operations) FROM production.work_order_operation_sheets s WHERE s.operation_id=op.id) AS sheet`;
const OPERATION_FROM=`production.work_order_operations op LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id LEFT JOIN system.machine_groups mg ON mg.id=op.machine_group_id LEFT JOIN system.machines m ON m.id=op.machine_id`;
// İş emri planı veri erişimi.
export function createPlanRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return {
  transaction:work=>db.transaction(work),
  audit:(entry,transaction)=>appendAudit(transaction,entry),
  async getPlan(id,transaction,{lock=false}={}) {
   if(lock) await write('SELECT id FROM production.work_orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   const [row]=await query(`SELECT ${PLAN_COLUMNS} FROM ${PLAN_FROM} WHERE w.id=CAST(:id AS bigint)`,{id},transaction);
   return row??null;
  },
  operations:(workOrderId,transaction)=>query(`SELECT ${OPERATION_COLUMNS} FROM ${OPERATION_FROM} WHERE op.work_order_id=CAST(:workOrderId AS bigint) ORDER BY op.step_no`,
   {workOrderId},transaction),
  // Aynı parça revizyonunun en son (bu iş emri dışındaki) işlem sırası olan iş emri.
  async previousWorkOrder(workOrderId,partRevisionId,transaction) {
   const [row]=await query(`SELECT w.id::text AS id,w.number,w.method,w.first_article_required FROM production.work_orders w
    WHERE w.part_revision_id=CAST(:partRevisionId AS bigint) AND w.id<>CAST(:workOrderId AS bigint)
     AND EXISTS (SELECT 1 FROM production.work_order_operations op WHERE op.work_order_id=w.id) ORDER BY w.id DESC LIMIT 1`,{workOrderId,partRevisionId},transaction);
   return row??null;
  },
  // Sistem işlem türleri (kod → kayıt).
  systemTypes:transaction=>query(`SELECT id::text AS id,code,name,active FROM production.operation_types WHERE code IS NOT NULL`,{},transaction),
  // Kimliklere göre kayıtlar (doğrulama için; pasifler dahil).
  async lookup(transaction,{operationTypes,processTypes,machineGroups,machines}) {
   const get=(sql,ids)=>ids.length?query(sql,{ids},transaction):Promise.resolve([]);
   const [types,processes,groups,machineRows]=await Promise.all([
    get(`SELECT id::text AS id,code,name,category,requires_machine_group,active FROM production.operation_types WHERE id IN (:ids)`,operationTypes),
    get(`SELECT id::text AS id,name,active FROM external.process_types WHERE id IN (:ids)`,processTypes),
    get(`SELECT id::text AS id,name,active FROM system.machine_groups WHERE id IN (:ids)`,machineGroups),
    get(`SELECT id::text AS id,code,kind,machine_group_id::text AS machine_group_id,active FROM system.machines WHERE id IN (:ids)`,machines)]);
   const map=rows=>new Map(rows.map(row=>[row.id,row]));
   return {types:map(types),processes:map(processes),groups:map(groups),machines:map(machineRows)};
  },
  // Kapak ve yöntemi sürüm koşuluyla günceller (version her zaman artar: işlem sırası değişikliği de sürüm sayılır).
  async updateCover(id,version,cover,actorId,transaction) {
   const [row]=await write(`UPDATE production.work_orders SET method=:method,first_article_required=:first_article_required,
    measurement_ratio=CAST(:measurement_ratio AS numeric),cam_revision=:cam_revision,cam_archive=:cam_archive,design_archive=:design_archive,
    planned_start_date=CAST(:planned_start_date AS date),target_date=CAST(:target_date AS date),project_manager_id=CAST(:project_manager_id AS bigint),
    production_manager_id=CAST(:production_manager_id AS bigint),quality_manager_id=CAST(:quality_manager_id AS bigint),planning_engineer_id=CAST(:planning_engineer_id AS bigint),
    version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version AND status IN ('planned','released') RETURNING version`,
    {...cover,id,version,actorId},transaction);
   return row??null;
  },
  // İşlem sırasını bütünüyle yeniden yazar (bu adımda hiçbir adım başlamamıştır).
  async replaceOperations(workOrderId,operations,actorId,transaction) {
   await write(`DELETE FROM production.work_order_operation_sheets s USING production.work_order_operations op
    WHERE s.operation_id=op.id AND op.work_order_id=CAST(:workOrderId AS bigint) RETURNING s.id`,{workOrderId},transaction);
   await write('DELETE FROM production.work_order_operations WHERE work_order_id=CAST(:workOrderId AS bigint) RETURNING id',{workOrderId},transaction);
   for(const [index,item] of operations.entries()) {
    const [row]=await write(`INSERT INTO production.work_order_operations(created_by,updated_by,work_order_id,step_no,execution,operation_type_id,process_type_id,machine_group_id,
     machine_id,description,document_no,planned_quantity,notes) VALUES(:actorId,:actorId,CAST(:workOrderId AS bigint),:step,:execution,CAST(:operation_type_id AS bigint),
     CAST(:process_type_id AS bigint),CAST(:machine_group_id AS bigint),CAST(:machine_id AS bigint),:description,:document_no,CAST(:planned_quantity AS numeric),:notes)
     RETURNING id::text AS id`,{...item,step:index+1,workOrderId,actorId},transaction);
    if(item.sheet) await write(`INSERT INTO production.work_order_operation_sheets(created_by,updated_by,operation_id,sequence_label,fixture_no,vise_no,cam_program_no,
     cam_program_revision,cycle_minutes,setup_minutes,raw_material_size,measurement_ratio,notes,sub_operations) VALUES(:actorId,:actorId,CAST(:operationId AS bigint),
     :sequence_label,:fixture_no,:vise_no,:cam_program_no,:cam_program_revision,CAST(:cycle_minutes AS numeric),CAST(:setup_minutes AS numeric),:raw_material_size,
     CAST(:measurement_ratio AS numeric),:notes,CAST(:subs AS jsonb)) RETURNING id`,{...item.sheet,subs:JSON.stringify(item.sheet.sub_operations),operationId:row.id,actorId},transaction);
   }
  },
  // Üretime açma: malzeme beyanı ve açan.
  async release(id,version,actorId,transaction) {
   const [row]=await write(`UPDATE production.work_orders SET status='released',released_at=now(),released_by=:actorId,material_ready_confirmed_at=now(),
    material_ready_confirmed_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version AND status='planned' RETURNING version`,{id,version,actorId},transaction);
   return row??null;
  },
  // Personel adları (kapak için).
  staffNames:(ids,transaction)=>ids.length?query(`SELECT s.id::text AS id,s.full_name,j.name AS job_title FROM system.staff s JOIN system.job_titles j ON j.id=s.job_title_id
   WHERE s.id IN (:ids)`,{ids},transaction):Promise.resolve([]),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / iş emri planı repository (Adım 10). İşlem sırası ve föyler, bu adımda hiçbir adım başlamadığı için
 * tam liste olarak yeniden yazılır (Adım 11'de başlamış adımlar korunacak). Sipariş, müşteri, tür ve makine tabloları yalnız okunur.
 */
