// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Sistem ayarları (K-139).
import { readSetting } from '../../core/app-settings.js';
// İş emri + sipariş/kalem/müşteri bilgisi (kapak ve plan ekranı için). Termin: etkin (kalem, yoksa sipariş).
const PLAN_COLUMNS=`w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,w.version,w.is_urgent,w.method,w.first_article_required,
 w.measurement_ratio::text AS measurement_ratio,w.cam_revision,w.cam_archive,w.design_archive,to_char(w.planned_start_date,'YYYY-MM-DD') AS planned_start_date,
 to_char(w.target_date,'YYYY-MM-DD') AS target_date,w.project_manager_id::text AS project_manager_id,w.production_manager_id::text AS production_manager_id,
 w.quality_manager_id::text AS quality_manager_id,w.planning_engineer_id::text AS planning_engineer_id,
 w.material_ready_confirmed_at,mu.full_name AS material_ready_confirmed_by_name,w.released_at,ru.full_name AS released_by_name,w.completed_at,
 w.part_revision_id::text AS part_revision_id,w.order_id::text AS order_id,w.order_line_id::text AS order_line_id,
 o.work_order_number,o.customer_po,o.status AS order_status,to_char(o.due_date,'YYYY-MM-DD') AS order_due_date,
 l.line_no,l.part_no,l.description,l.drawing_revision,l.quantity::text AS line_quantity,l.lot_no,l.material_grade,l.material_standard,l.material_size,
 to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,c.code AS customer_code,pa.legal_name AS customer_name,
 COALESCE((SELECT pc.is_critical FROM production.parts pc WHERE pc.id=l.part_id),false) AS part_critical,
 COALESCE((SELECT json_agg(json_build_object('process_type_id',x.process_type_id::text,'stage',x.stage,'name',xp.name,'standard',x.standard) ORDER BY x.sort_order) FROM sales.order_line_processes x
  JOIN external.process_types xp ON xp.id=x.process_type_id WHERE x.order_line_id=l.id),'[]'::json) AS line_processes`;
const PLAN_FROM=`production.work_orders w JOIN sales.orders o ON o.id=w.order_id JOIN sales.order_lines l ON l.id=w.order_line_id
 JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id
 LEFT JOIN system.users mu ON mu.id=w.material_ready_confirmed_by LEFT JOIN system.users ru ON ru.id=w.released_by`;
// İşlem sırası satırı (adlar ve föy ile).
const OPERATION_COLUMNS=`op.id::text AS id,op.step_no,op.execution,op.operation_type_id::text AS operation_type_id,ot.name AS operation_type_name,ot.code AS operation_type_code,
 ot.category AS operation_category,ot.requires_machine_group,op.process_type_id::text AS process_type_id,pt.name AS process_type_name,
 op.machine_group_id::text AS machine_group_id,mg.name AS machine_group_name,op.machine_id::text AS machine_id,m.code AS machine_code,
 op.description,op.document_no,op.planned_quantity::text AS planned_quantity,op.notes,op.process_standard,op.status,op.skipped,op.first_piece_required,op.first_piece_waived,op.first_articles_join,op.started_at,op.completed_at,
 sts.full_name AS started_by_name,cps.full_name AS completed_by_name,
 COALESCE((SELECT json_agg(json_build_object('id',ch.id::text,'balloon_no',ch.balloon_no,'description',ch.description,'kind',ch.kind,'nominal',ch.nominal::text,
  'lower_limit',ch.lower_limit::text,'upper_limit',ch.upper_limit::text,'unit',ch.unit,'instrument',ch.instrument,'is_key',ch.is_key,'key_interval',ch.key_interval) ORDER BY ch.sort_order)
  FROM production.work_order_characteristics ch WHERE ch.operation_id=op.id),'[]'::json) AS characteristics,
 (SELECT json_build_object('sequence_label',s.sequence_label,'fixture_no',s.fixture_no,'vise_no',s.vise_no,'cam_program_no',s.cam_program_no,
  'cam_program_revision',s.cam_program_revision,'cycle_minutes',s.cycle_minutes::text,'setup_minutes',s.setup_minutes::text,'raw_material_size',s.raw_material_size,
  'measurement_ratio',s.measurement_ratio::text,'notes',s.notes,'sub_operations',s.sub_operations,'tools',s.tools) FROM production.work_order_operation_sheets s WHERE s.operation_id=op.id) AS sheet`;
const OPERATION_FROM=`production.work_order_operations op LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id LEFT JOIN system.machine_groups mg ON mg.id=op.machine_group_id LEFT JOIN system.machines m ON m.id=op.machine_id
 LEFT JOIN system.staff sts ON sts.id=op.started_by_staff_id LEFT JOIN system.staff cps ON cps.id=op.completed_by_staff_id`;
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
  routeHistory:(workOrderId,partRevisionId,{offset,limit},t)=>query(`SELECT w.id::text AS id,w.number,w.status,
   w.version,w.quantity::text AS quantity,to_char(w.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS created_on,
   (SELECT count(*)::int FROM production.work_order_operations a WHERE a.work_order_id=w.id) AS steps
   FROM production.work_orders w WHERE w.part_revision_id=CAST(:partRevisionId AS bigint)
   AND w.id<>CAST(:workOrderId AS bigint) AND EXISTS(SELECT 1 FROM production.work_order_operations a WHERE a.work_order_id=w.id)
   ORDER BY w.id DESC LIMIT :limit OFFSET :offset`,{workOrderId,partRevisionId,offset,limit:limit+1},t),
  // Aynı parça revizyonunun en son (bu iş emri dışındaki) işlem sırası olan iş emri.
  async previousWorkOrder(workOrderId,partRevisionId,transaction,sourceId=null) {
   const [row]=await query(`SELECT w.id::text AS id,w.number,w.method,w.status,w.version,w.first_article_required FROM production.work_orders w
    WHERE w.part_revision_id=CAST(:partRevisionId AS bigint) AND w.id<>CAST(:workOrderId AS bigint)
     AND (CAST(:sourceId AS bigint) IS NULL OR w.id=CAST(:sourceId AS bigint))
     AND EXISTS (SELECT 1 FROM production.work_order_operations op WHERE op.work_order_id=w.id) ORDER BY w.id DESC LIMIT 1`,{workOrderId,partRevisionId,sourceId},transaction);
   return row??null;
  },
  // Kritik ölçü sıklığının varsayılanı (K-145; sistem ayarı).
  defaultKeyInterval:transaction=>readSetting(db,'critical_measure_interval',transaction),
  revisionState:async(partRevisionId,transaction)=>(await query(`SELECT x.status,(SELECT b.id::text FROM production.boms b WHERE b.part_revision_id=x.id) AS bom_id
   FROM production.part_revisions x WHERE x.id=CAST(:partRevisionId AS bigint)`,{partRevisionId},transaction))[0]??null,
  // Parça revizyonunun standart rotası (K-116; yoksa null).
  async routing(partRevisionId,transaction) {
   const [row]=await query(`SELECT r.id::text AS id,r.version,r.operations,r.updated_at,w.number AS source_work_order_number FROM production.routings r
    JOIN production.work_orders w ON w.id=r.source_work_order_id WHERE r.part_revision_id=CAST(:partRevisionId AS bigint)`,{partRevisionId},transaction);
   return row??null;
  },
  // Sistem işlem türleri (kod → kayıt).
  systemTypes:transaction=>query(`SELECT id::text AS id,code,name,active,in_house_allowed,subcontract_allowed FROM production.operation_types WHERE code IS NOT NULL`,{},transaction),
  // Kimliklere göre kayıtlar (doğrulama için; pasifler dahil).
  // Takım listesi (K-086): stock.items'tan kesici takım / tutucu (salt okuma).
  toolItems:(ids,transaction)=>ids.length?query(`SELECT i.id::text AS id,i.code,i.name,i.kind,k.usage AS kind_usage,i.dimensions,i.active FROM stock.items i LEFT JOIN stock.item_kinds k ON k.key=i.kind WHERE i.id IN (:ids)`,{ids},transaction):Promise.resolve([]),
  toolOptions:transaction=>query(`SELECT i.id::text AS id,i.code,i.name,i.kind,k.name AS kind_name,i.dimensions FROM stock.items i JOIN stock.item_kinds k ON k.key=i.kind WHERE i.active AND k.usage='tool' ORDER BY i.kind,i.code`,{},transaction),
  async lookup(transaction,{operationTypes,processTypes,machineGroups,machines}) {
   const get=(sql,ids)=>ids.length?query(sql,{ids},transaction):Promise.resolve([]);
   const [types,processes,groups,machineRows]=await Promise.all([
    get(`SELECT id::text AS id,code,name,category,requires_machine_group,in_house_allowed,subcontract_allowed,measurable,active FROM production.operation_types WHERE id IN (:ids)`,operationTypes),
    get(`SELECT id::text AS id,name,active FROM external.process_types WHERE id IN (:ids)`,processTypes),
    get(`SELECT id::text AS id,name,active FROM system.machine_groups WHERE id IN (:ids)`,machineGroups),
    get(`SELECT id::text AS id,code,kind,machine_group_id::text AS machine_group_id,active FROM system.machines WHERE id IN (:ids)`,machines)]);
   const map=rows=>new Map(rows.map(row=>[row.id,row]));
   return {types:map(types),processes:map(processes),groups:map(groups),machines:map(machineRows)};
  },
  // Kapağı sürüm koşuluyla günceller (method yazılmaz, K-069) (version her zaman artar: işlem sırası değişikliği de sürüm sayılır).
  async updateCover(id,version,cover,actorId,transaction) {
   const [row]=await write(`UPDATE production.work_orders SET first_article_required=:first_article_required,
    measurement_ratio=CAST(:measurement_ratio AS numeric),cam_revision=:cam_revision,cam_archive=:cam_archive,design_archive=:design_archive,
    planned_start_date=CAST(:planned_start_date AS date),target_date=CAST(:target_date AS date),project_manager_id=CAST(:project_manager_id AS bigint),
    production_manager_id=CAST(:production_manager_id AS bigint),quality_manager_id=CAST(:quality_manager_id AS bigint),planning_engineer_id=CAST(:planning_engineer_id AS bigint),
    version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version AND status IN ('planned','released') RETURNING version`,
    {...cover,id,version,actorId},transaction);
   return row??null;
  },
  skipPending:(workOrderId,transaction)=>query(`SELECT count(*)::int AS n FROM production.operation_skip_requests WHERE work_order_id=CAST(:workOrderId AS bigint) AND status='pending'`,{workOrderId},transaction).then(rows=>rows[0].n>0),
  // İşlem sırasının başlamamış kısmını yeniden yazar: başlamış adımlar (ilk keep adım) korunur, kalanı silinip sırayla eklenir.
  async replaceOperations(workOrderId,operations,actorId,transaction,keep=0) {
   const planned=`SELECT id FROM production.work_order_operations WHERE work_order_id=CAST(:workOrderId AS bigint) AND status='planned'`;
   await write(`DELETE FROM production.work_order_operation_sheets WHERE operation_id IN (${planned}) RETURNING id`,{workOrderId},transaction);
   await write(`DELETE FROM production.work_order_characteristics WHERE operation_id IN (${planned}) RETURNING id`,{workOrderId},transaction);
   await write(`DELETE FROM production.work_order_operations WHERE work_order_id=CAST(:workOrderId AS bigint) AND status='planned' RETURNING id`,{workOrderId},transaction);
   for(const [index,item] of operations.entries()) {
    if(index<keep) continue;
    const [row]=await write(`INSERT INTO production.work_order_operations(created_by,updated_by,work_order_id,step_no,execution,operation_type_id,process_type_id,machine_group_id,
     machine_id,description,document_no,planned_quantity,notes,process_standard,first_piece_waived,first_articles_join) VALUES(:actorId,:actorId,CAST(:workOrderId AS bigint),:step,:execution,CAST(:operation_type_id AS bigint),
     CAST(:process_type_id AS bigint),CAST(:machine_group_id AS bigint),CAST(:machine_id AS bigint),:description,:document_no,CAST(:planned_quantity AS numeric),:notes,:process_standard,:waived,:joins)
     RETURNING id::text AS id`,{...item,process_standard:item.process_standard??null,waived:item.first_piece_waived===true,joins:item.first_articles_join===true,step:index+1,workOrderId,actorId},transaction);
    for(const [order,ch] of (item.characteristics??[]).entries()) await write(`INSERT INTO production.work_order_characteristics(created_by,updated_by,operation_id,sort_order,balloon_no,
     description,kind,nominal,lower_limit,upper_limit,unit,instrument,is_key,key_interval) VALUES(:actorId,:actorId,CAST(:operationId AS bigint),:order,:balloon_no,:description,:kind,
     CAST(:nominal AS numeric),CAST(:lower_limit AS numeric),CAST(:upper_limit AS numeric),:unit,:instrument,:is_key,CAST(:key_interval AS integer)) RETURNING id`,{...ch,order:order+1,operationId:row.id,actorId},transaction);
    if(item.sheet) await write(`INSERT INTO production.work_order_operation_sheets(created_by,updated_by,operation_id,sequence_label,fixture_no,vise_no,cam_program_no,
     cam_program_revision,cycle_minutes,setup_minutes,raw_material_size,measurement_ratio,notes,sub_operations,tools) VALUES(:actorId,:actorId,CAST(:operationId AS bigint),
     :sequence_label,:fixture_no,:vise_no,:cam_program_no,:cam_program_revision,CAST(:cycle_minutes AS numeric),CAST(:setup_minutes AS numeric),:raw_material_size,
     CAST(:measurement_ratio AS numeric),:notes,CAST(:subs AS jsonb),CAST(:tools AS jsonb)) RETURNING id`,{...item.sheet,subs:JSON.stringify(item.sheet.sub_operations),tools:JSON.stringify(item.sheet.tools??[]),operationId:row.id,actorId},transaction);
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
 * Katman: production modülü / iş emri planı repository (Adım 10). İşlem sırasının başlamamış kısmı (föy ve ölçüleriyle) tam liste
 * olarak yeniden yazılır; başlamış/bitmiş adımlar (Adım 11) ve onlara bağlı ayar, kayıt ve ölçümler korunur. Sipariş, müşteri, tür ve makine tabloları yalnız okunur.
 */
