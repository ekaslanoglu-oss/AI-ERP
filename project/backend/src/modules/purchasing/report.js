import { TODAY,inPeriod,reportReader } from '../../core/report.js';
import { METRICS_SQL } from './supplier-evaluations.js';
// Tedarikçi raporu (K-137). Teslim ve kalite oranı yıllık değerlendirmenin sorgusudur (METRICS_SQL); burada tedarikçi başına, seçilen dönemde çalışır.
// Değerlendirme sorgusunda bitiş günü hariçtir, rapor döneminde dahildir; bu yüzden bir gün eklenir.
const METRICS=METRICS_SQL.replaceAll(':supplierId','s.id').replaceAll('CAST(:to AS date)','(CAST(:to AS date)+1)');
const SUPPLIERS='purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id';
// Beklenen gününden sonra gelenler; beklenen gün değerlendirmedekiyle aynı sırayla bulunur.
const LATE=`(SELECT l.supplier_id,l.gkk_number AS number,'material' AS kind,l.received_on,COALESCE(ol.expected_on,o.expected_on,r.expected_on) AS expected_on
  FROM stock.lots l LEFT JOIN purchasing.order_lines ol ON ol.id=l.purchase_order_line_id LEFT JOIN purchasing.orders o ON o.id=ol.order_id LEFT JOIN purchasing.requests r ON r.id=l.purchase_request_id
 UNION ALL SELECT d.supplier_id,d.number,'external',r.received_on,d.expected_return_on FROM external.receipts r JOIN external.dispatches d ON d.id=r.dispatch_id)`;
export async function supplierReport(t,period) {
 const read=reportReader(t,period);
 const suppliers=await read.table(`SELECT s.code,p.legal_name AS supplier,
   CASE WHEN s.approval_status<>'not_approved' AND s.approval_valid_until<${TODAY} THEN 'expired' ELSE s.approval_status END AS approval,
   f.material_receipts,f.external_receipts,f.dated,f.on_time,f.dated-f.on_time AS late,f.delivery_rate,f.decided_quantity,f.accepted_quantity,
   (CAST(f.decided_quantity AS numeric)-CAST(f.accepted_quantity AS numeric))::text AS rejected_quantity,f.quality_rate,f.pending_quality,e.period_year AS score_year,e.score::text AS score,e.grade
  FROM ${SUPPLIERS} CROSS JOIN LATERAL (${METRICS}) f
  LEFT JOIN LATERAL (SELECT x.period_year,x.score,x.grade FROM purchasing.supplier_evaluations x WHERE x.supplier_id=s.id AND x.status='completed'
   AND x.period_year<=extract(year FROM CAST(:to AS date)) ORDER BY x.period_year DESC LIMIT 1) e ON true
  WHERE f.material_receipts+f.external_receipts>0 ORDER BY s.code`,['delivery_rate','decided_quantity','accepted_quantity','rejected_quantity','quality_rate','score']);
 const summary={suppliers:suppliers.rows.length,receipts:0,on_time:0,late:0,pending_quality:0};
 for(const row of suppliers.rows) {
  summary.receipts+=row.material_receipts+row.external_receipts;summary.on_time+=row.on_time;summary.late+=row.late;summary.pending_quality+=row.pending_quality;
 }
 return {summary,tables:{suppliers,
  late:await read.table(`SELECT s.code,p.legal_name AS supplier,x.kind,x.number,x.expected_on::text AS expected_on,x.received_on::text AS received_on,x.received_on-x.expected_on AS days_late
   FROM ${LATE} x JOIN ${SUPPLIERS} ON s.id=x.supplier_id WHERE ${inPeriod('x.received_on')} AND x.received_on>x.expected_on ORDER BY s.code,x.received_on,x.number`)}};
}
