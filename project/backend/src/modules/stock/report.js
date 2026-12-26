import { localDay,localInPeriod,reportReader } from '../../core/report.js';
// Stok raporu (K-137): yalnız miktar, para yok. Dönem başı + hareketler = dönem sonu; hepsi hareket defterinden (stock.movements, işaretli miktar).
const DAY=localDay('m.created_at');
const during=kinds=>`COALESCE(sum(m.quantity) FILTER (WHERE m.kind IN (${kinds}) AND ${localInPeriod('m.created_at')}),0)::text`;
const LEFT='(f.quantity-f.issued_quantity-f.rejected_quantity)';
export async function stockReport(t,period) {
 const read=reportReader(t,period);
 const items=await read.table(`SELECT i.code,i.name,k.name AS kind,i.unit,
   COALESCE(sum(m.quantity) FILTER (WHERE ${DAY}<CAST(:from AS date)),0)::text AS opening,${during(`'receipt'`)} AS received,${during(`'issue'`)} AS issued,${during(`'return'`)} AS returned,
   ${during(`'scrap'`)} AS scrapped,${during(`'adjustment'`)} AS adjusted,${during(`'transfer_out','transfer_in'`)} AS in_transfer,
   COALESCE(sum(m.quantity) FILTER (WHERE ${DAY}<=CAST(:to AS date)),0)::text AS closing,i.min_quantity::text AS min_quantity
  FROM stock.items i JOIN stock.item_kinds k ON k.key=i.kind LEFT JOIN stock.movements m ON m.item_id=i.id
  GROUP BY i.id,k.name HAVING i.active OR count(m.id) FILTER (WHERE ${localInPeriod('m.created_at')})>0
   OR COALESCE(sum(m.quantity) FILTER (WHERE ${DAY}<=CAST(:to AS date)),0)<>0 ORDER BY k.name,i.code`,
 ['opening','received','issued','returned','scrapped','adjusted','in_transfer','closing','min_quantity']);
 const summary=await read.one(`SELECT count(DISTINCT m.item_id)::int AS moved_items,count(*)::int AS movements,count(*) FILTER (WHERE m.kind='receipt')::int AS receipts,
  count(*) FILTER (WHERE m.kind='issue')::int AS issues,count(*) FILTER (WHERE m.kind='scrap')::int AS scraps FROM stock.movements m WHERE ${localInPeriod('m.created_at')}`);
 return {summary,tables:{
  items,
  movements:await read.table(`SELECT ${DAY}::text AS day,i.code,i.name,m.kind,l.gkk_number,l.lot_no,m.quantity::text AS quantity,i.unit,w.number AS work_order,m.reason
   FROM stock.movements m JOIN stock.items i ON i.id=m.item_id JOIN stock.lots l ON l.id=m.lot_id LEFT JOIN production.work_orders w ON w.id=m.work_order_id
   WHERE ${localInPeriod('m.created_at')} ORDER BY m.created_at,m.id`,['quantity']),
  finished:await read.table(`SELECT f.number,ol.part_no,w.number AS work_order,f.stored_on::text AS stored_on,f.quantity::text AS quantity,f.issued_quantity::text AS issued,
   f.rejected_quantity::text AS rejected,${LEFT}::text AS on_hand FROM stock.finished_lots f JOIN production.work_orders w ON w.id=f.work_order_id JOIN sales.order_lines ol ON ol.id=w.order_line_id
   WHERE f.cancelled_at IS NULL AND ${LEFT}>0 ORDER BY ol.part_no,f.id`,['quantity','issued','rejected','on_hand']),
  semi_finished:await read.table(`SELECT ol.part_no,w.number AS work_order,y.stored_on::text AS stored_on,y.quantity::text AS quantity,y.issued_quantity::text AS issued,
   (y.quantity-y.issued_quantity-y.rejected_quantity)::text AS on_hand FROM stock.wip_lots y JOIN production.work_orders w ON w.id=y.work_order_id JOIN sales.order_lines ol ON ol.id=w.order_line_id
   WHERE y.quantity-y.issued_quantity-y.rejected_quantity>0 ORDER BY ol.part_no,y.id`,['quantity','issued','on_hand']),
 }};
}
