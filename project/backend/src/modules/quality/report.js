import { localDay,localInPeriod,reportReader } from '../../core/report.js';
import { trimDecimal } from '../../core/format.js';
import { computeFigures } from './management-reviews.js';
import { periodFigure } from './objectives.js';
// Kalite raporu (K-137). Sayılar YGG'nin (computeFigures), oranlar kalite hedeflerinin (periodFigure) hesabıdır; ayrı formül yazılmaz.
const trimmed=value=>value===null?null:trimDecimal(value);
const UYG=`quality.nonconformances n JOIN production.work_orders w ON w.id=n.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id`;
export async function qualityReport(t,period) {
 const read=reportReader(t,period), figures=await computeFigures(t,{periodFrom:period.from,periodTo:period.to});
 const defects=await periodFigure(t,'defect_rate',period), returned=await periodFigure(t,'return_rate',period);
 const nc=figures.nonconformities, capa=figures.corrective_actions, counts=map=>({rows:Object.entries(map).map(([key,count])=>({key,count})),truncated:false});
 return {summary:{nonconformances:nc.total,nonconforming_quantity:trimDecimal(nc.quantity),open_nonconformances:nc.open_now,defect_rate:trimmed(defects.value),returns:figures.returns.count,
   returned_quantity:trimDecimal(figures.returns.quantity),return_rate:trimmed(returned.value),capa_opened:capa.opened,capa_closed:capa.closed,capa_overdue:capa.overdue_now},
  tables:{
   sources:counts(nc.by_source),dispositions:counts(nc.by_disposition),
   parts:await read.table(`SELECT l.part_no,count(*)::int AS count,sum(n.quantity)::text AS quantity FROM ${UYG} WHERE ${localInPeriod('n.detected_at')}
    GROUP BY l.part_no ORDER BY sum(n.quantity) DESC,l.part_no`,['quantity']),
   nonconformances:await read.table(`SELECT n.number,${localDay('n.detected_at')}::text AS detected_on,w.number AS work_order,l.part_no,n.source,n.quantity::text AS quantity,n.description,n.disposition,n.status
    FROM ${UYG} WHERE ${localInPeriod('n.detected_at')} ORDER BY n.detected_at,n.id`,['quantity']),
   corrective_actions:await read.table(`SELECT a.number,${localDay('a.created_at')}::text AS opened_on,a.title,u.full_name AS owner,a.due_date::text AS due_date,a.status,${localDay('a.closed_at')}::text AS closed_on
    FROM quality.corrective_actions a JOIN system.users u ON u.id=a.owner_user_id WHERE a.status<>'cancelled' AND ${localInPeriod('a.created_at')} ORDER BY a.created_at,a.id`),
   returns:await read.table(`SELECT r.number,${localDay('r.created_at')}::text AS opened_on,c.code AS customer_code,l.part_no,s.number AS shipment,r.quantity::text AS quantity,r.reason,r.status
    FROM sales.returns r JOIN sales.shipments s ON s.id=r.shipment_id JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id JOIN sales.customers c ON c.id=o.customer_id
    WHERE r.status<>'cancelled' AND ${localInPeriod('r.created_at')} ORDER BY r.created_at,r.id`,['quantity']),
  }};
}
