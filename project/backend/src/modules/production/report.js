import { localDay,localInPeriod,reportReader } from '../../core/report.js';
// Üretim raporu (K-137). Kaynak atölye adet kayıtlarıdır (iptaller hariç). Bir parça her adımda yeniden kaydedildiği için iş emrinin "işlenen" adedi en yüksek adımın adedidir
// (kalite hedefiyle aynı kural); tezgâh ve kişi tablolarında adımların adetleri toplanır, yani aynı parça iki tezgâhta işlendiyse ikisinde de sayılır.
const ENTRIES=`production.operation_entries e JOIN production.work_order_operations op ON op.id=e.operation_id JOIN production.work_orders w ON w.id=op.work_order_id`;
const WHERE=`e.check_status<>'cancelled' AND ${localInPeriod('e.recorded_at')}`;
const LINE=`JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=l.order_id JOIN sales.customers c ON c.id=o.customer_id`;
const STEPS=`(SELECT op.work_order_id,sum(e.good_quantity+e.nonconforming_quantity) AS processed,sum(e.nonconforming_quantity) AS nonconforming FROM ${ENTRIES} WHERE ${WHERE} GROUP BY op.work_order_id,op.id)`;
const JOBS=`(SELECT work_order_id,max(processed) AS processed,sum(nonconforming) AS nonconforming FROM ${STEPS} s GROUP BY work_order_id)`;
const TOTALS=`count(DISTINCT w.id)::int AS work_orders,count(*)::int AS entries,sum(e.good_quantity)::text AS good,sum(e.nonconforming_quantity)::text AS nonconforming,
 round(sum(e.nonconforming_quantity)*100/sum(e.good_quantity+e.nonconforming_quantity),2)::text AS nonconforming_rate`;
const DECIMALS=['good','nonconforming','nonconforming_rate'];
// people: kişi dökümü yalnız ayrı izni olana hazırlanır; izin yoksa sorgu hiç çalışmaz.
export async function productionReport(t,period,{people=false}={}) {
 const read=reportReader(t,period);
 const summary=await read.one(`SELECT (SELECT count(*)::int FROM ${JOBS} j) AS work_orders,(SELECT COALESCE(sum(processed),0)::text FROM ${JOBS} j) AS processed,
  (SELECT COALESCE(sum(nonconforming),0)::text FROM ${JOBS} j) AS nonconforming,
  (SELECT count(*)::int FROM production.work_orders w WHERE w.status='completed' AND ${localInPeriod('w.completed_at')}) AS completed,
  (SELECT COALESCE(sum(w.completed_quantity),0)::text FROM production.work_orders w WHERE w.status='completed' AND ${localInPeriod('w.completed_at')}) AS completed_quantity`,
 ['processed','nonconforming','completed_quantity']);
 const tables={
  work_orders:await read.table(`SELECT w.number AS work_order,c.code AS customer_code,l.part_no,l.description AS part_name,w.quantity::text AS quantity,j.processed::text AS processed,
   j.nonconforming::text AS nonconforming,w.status,${localDay('w.completed_at')}::text AS completed_on
   FROM ${JOBS} j JOIN production.work_orders w ON w.id=j.work_order_id ${LINE} ORDER BY w.number`,['quantity','processed','nonconforming']),
  completed:await read.table(`SELECT w.number AS work_order,c.code AS customer_code,l.part_no,w.quantity::text AS quantity,w.completed_quantity::text AS completed_quantity,
   ${localDay('w.completed_at')}::text AS completed_on FROM production.work_orders w ${LINE}
   WHERE w.status='completed' AND ${localInPeriod('w.completed_at')} ORDER BY w.completed_at,w.id`,['quantity','completed_quantity']),
  machines:await read.table(`SELECT m.code AS machine_code,m.name AS machine,${TOTALS} FROM ${ENTRIES} LEFT JOIN production.operation_setups su ON su.id=e.setup_id
   JOIN system.machines m ON m.id=COALESCE(su.machine_id,op.machine_id) WHERE ${WHERE} GROUP BY m.id,m.code,m.name ORDER BY m.code`,DECIMALS),
 };
 if(people) tables.people=await read.table(`SELECT st.full_name AS person,${TOTALS} FROM ${ENTRIES} JOIN system.staff st ON st.id=e.performed_by_staff_id
  WHERE ${WHERE} GROUP BY st.id,st.full_name ORDER BY st.full_name,st.id`,DECIMALS);
 return {summary,tables};
}
