// Sorgu türü.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Çizelge hesaplayıcısı (K-108).
import { buildSchedule } from './schedule-engine.js';

// Çizelgeye giren adımlar: üretimdeki iş emirlerinin içeride yapılan, bitmemiş, makineye ya da tezgâh grubuna bağlı adımları.
// Başlamış adımın tezgâhı son ayardaki tezgâhtır; elle sıralanmış adımın tezgâhı ve konumu schedule_slots'tan gelir.
const OPERATIONS_SQL=`SELECT op.id::text AS operation_id,w.id::text AS work_order_id,w.number AS work_order_number,w.is_urgent,op.step_no,op.status,
 op.machine_id::text AS plan_machine_id,ls.machine_id::text AS setup_machine_id,op.machine_group_id::text AS machine_group_id,mg.name AS machine_group_name,
 ms.machine_id::text AS slot_machine_id,sl.position AS slot_position,
 COALESCE(ot.name,pt.name) AS type_name,op.description,l.part_no,l.description AS part_name,
 COALESCE(op.planned_quantity,w.quantity)::text AS quantity,COALESCE(e.good,0)::text AS good,COALESCE(e.nc,0)::text AS nonconforming,
 sh.cycle_minutes::text AS cycle_minutes,sh.setup_minutes::text AS setup_minutes,op.started_at,ls.first_piece_status,
 to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date
 FROM production.work_order_operations op JOIN production.work_orders w ON w.id=op.work_order_id
 JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
 LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
 LEFT JOIN system.machine_groups mg ON mg.id=op.machine_group_id LEFT JOIN production.work_order_operation_sheets sh ON sh.operation_id=op.id
 LEFT JOIN production.schedule_slots sl ON sl.operation_id=op.id LEFT JOIN production.machine_schedules ms ON ms.id=sl.schedule_id
 LEFT JOIN LATERAL (SELECT s.machine_id,s.first_piece_status FROM production.operation_setups s WHERE s.operation_id=op.id ORDER BY s.setup_no DESC LIMIT 1) ls ON true
 LEFT JOIN LATERAL (SELECT sum(x.good_quantity) FILTER (WHERE x.check_status<>'cancelled') AS good,sum(x.nonconforming_quantity) FILTER (WHERE x.check_status<>'cancelled') AS nc
  FROM production.operation_entries x WHERE x.operation_id=op.id) e ON true
 WHERE w.status='released' AND op.status IN ('planned','started') AND op.execution='in_house'
  AND (op.machine_id IS NOT NULL OR ls.machine_id IS NOT NULL OR op.machine_group_id IS NOT NULL)`;
const MACHINES_SQL=`SELECT m.id::text AS id,m.code,m.name,m.machine_group_id::text AS machine_group_id,g.name AS machine_group_name,ms.version AS schedule_version
 FROM system.machines m LEFT JOIN system.machine_groups g ON g.id=m.machine_group_id LEFT JOIN production.machine_schedules ms ON ms.machine_id=m.id
 WHERE m.active AND m.kind='machine' ORDER BY g.name NULLS LAST,m.code`;

// Çizelgeyi çağıranın transaction'ında hesaplar: takvim + bakım (machines public index), tezgâhlar ve adımlar.
export async function loadSchedule(db,t,inputs,now) {
 requireTransaction(t);
 const query=sql=>db.query(sql,{transaction:t,type:QueryTypes.SELECT});
 const source=await inputs.read(t);
 const machines=await query(MACHINES_SQL), rows=await query(OPERATIONS_SQL);
 return {...buildSchedule({calendar:source.calendar,machines,rows,maintenance:source.maintenance,now}),calendar_version:source.calendarVersion};
}

// Makine panosu (Ana Sayfa): aynı çizelge, salt okuma.
export function createMachineBoard(db,{inputs,clock=()=>new Date()}) {
 return {board:()=>db.transaction(t=>loadSchedule(db,t,inputs,clock()))};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / makine panosu ve çizelge verisi (Ana Sayfa "Makine durumu" ve "Makine çizelgesi", Planlama ekranı, atölye sırası).
 * GET /production/machine-board (production.work-orders.read): etkin tezgâhlar; her birinde başlamış adım, sıradaki adımlar (elle sıra, sonra otomatik),
 * bakım / arıza engelleri ve çizelge çubukları (schedule-engine.js, K-108). Takvim ve bakım machines modülünden (buildScheduleInputs).
 */
