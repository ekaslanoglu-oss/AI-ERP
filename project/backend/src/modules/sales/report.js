import { TODAY,inPeriod,reportReader } from '../../core/report.js';
// Termin raporu (K-137). "Zamanında" tanımı YGG ve kalite hedefiyle aynıdır: termini olan sevkiyatta sevk günü <= kalem termini, yoksa sipariş termini.
const DUE='COALESCE(l.due_date,o.due_date)';
const SHIPPED=`sales.shipments s JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id JOIN sales.customers c ON c.id=o.customer_id
 JOIN accounting.parties p ON p.id=c.party_id JOIN production.work_orders w ON w.id=s.work_order_id`;
const WHERE=`s.status='shipped' AND ${inPeriod('s.shipped_on')}`;
const COUNTS=`count(*)::int AS shipped,count(*) FILTER (WHERE s.shipped_on<=${DUE})::int AS on_time,count(*) FILTER (WHERE s.shipped_on>${DUE})::int AS late,
 count(*) FILTER (WHERE ${DUE} IS NULL)::int AS no_due_date,round(count(*) FILTER (WHERE s.shipped_on<=${DUE})*100.0/NULLIF(count(${DUE}),0),1)::text AS on_time_rate`;
// Müşteride kalan sevkiyat adedi (iade düşülür): iade edilen parça yeniden sevk edilecektir.
const DELIVERED=`COALESCE((SELECT sum(x.quantity) FROM sales.shipments x WHERE x.order_line_id=l.id AND x.status='shipped'),0)
 -COALESCE((SELECT sum(r.quantity) FROM sales.returns r JOIN sales.shipments x ON x.id=r.shipment_id WHERE x.order_line_id=l.id AND r.status<>'cancelled'),0)`;
// Dönem sonuna kadar termini gelen, tamamı gitmemiş kalemler; durum bugüne göredir.
const OPEN=`(SELECT w.number AS work_order,c.code AS customer_code,p.legal_name AS customer,o.customer_po,l.part_no,l.quantity,${DELIVERED} AS shipped_quantity,
  COALESCE(l.original_due_date,o.original_due_date)::text AS original_due_date,${DUE}::text AS due_date,greatest(${TODAY}-${DUE},0) AS days_late
 FROM sales.order_lines l JOIN sales.orders o ON o.id=l.order_id JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id
  LEFT JOIN production.work_orders w ON w.order_line_id=l.id AND w.status<>'cancelled'
 WHERE o.status='confirmed' AND l.status='open' AND ${DUE}<=CAST(:to AS date)) x WHERE x.quantity>x.shipped_quantity`;
export async function deliveryReport(t,period) {
 const read=reportReader(t,period);
 const shipments=await read.one(`SELECT ${COUNTS} FROM ${SHIPPED} WHERE ${WHERE}`,['on_time_rate']);
 const open=await read.one(`SELECT count(*) FILTER (WHERE days_late>0)::int AS overdue_now,count(*) FILTER (WHERE days_late=0)::int AS waiting_now FROM ${OPEN}`);
 return {summary:{...shipments,...open},tables:{
  open_lines:await read.table(`SELECT x.work_order,x.customer_code,x.customer,x.customer_po,x.part_no,x.quantity::text AS quantity,x.shipped_quantity::text AS shipped_quantity,
   (x.quantity-x.shipped_quantity)::text AS remaining,x.original_due_date,x.due_date,x.days_late FROM ${OPEN} ORDER BY x.due_date,x.work_order`,['quantity','shipped_quantity','remaining']),
  customers:await read.table(`SELECT c.code AS customer_code,p.legal_name AS customer,${COUNTS} FROM ${SHIPPED} WHERE ${WHERE} GROUP BY c.id,c.code,p.legal_name ORDER BY c.code`,['on_time_rate']),
  shipments:await read.table(`SELECT s.number,s.shipped_on::text AS shipped_on,w.number AS work_order,c.code AS customer_code,p.legal_name AS customer,o.customer_po,l.part_no,s.quantity::text AS quantity,
   ${DUE}::text AS due_date,CASE WHEN s.shipped_on>${DUE} THEN s.shipped_on-${DUE} END AS days_late,
   CASE WHEN ${DUE} IS NULL THEN 'no_due_date' WHEN s.shipped_on<=${DUE} THEN 'on_time' ELSE 'late' END AS result
   FROM ${SHIPPED} WHERE ${WHERE} ORDER BY s.shipped_on,s.id`,['quantity']),
 }};
}
