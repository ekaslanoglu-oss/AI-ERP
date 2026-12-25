// Ortak uyarı yardımcıları.
import { QueryTypes } from 'sequelize';
import { alertQuery,joinText,todayIso,trDate } from '../../core/alerts.js';
import { trimDecimal } from '../../core/format.js';
import { ITEM_COLUMNS,presentItem } from './stock.js';
import { createInstruments } from './instruments.js';
const CALIBRATION={expired:['danger','Kalibrasyon süresi doldu'],failed:['danger','Kalibrasyonda uygun çıkmadı'],none:['warning','Kalibrasyon kaydı yok'],due_soon:['warning','Kalibrasyon süresi doluyor']};
// Depo uyarıları (K-134): kritik stok, kalibrasyon, kalite kararı bekleyen mal kabul ve bitmiş ürün çekme.
export function createStockAlerts(db) {
 const query=alertQuery(db), instruments=createInstruments(db);
 return Object.freeze({
  // Kullanılabilir adedi kritik sınırın altında olan kartlar. Anahtarda son giriş lotu var: mal gelip stok yeniden düşerse yeni bildirim olur.
  async criticalItems() {
   const rows=await db.query(`SELECT ${ITEM_COLUMNS},(SELECT max(q.id) FROM stock.lots q WHERE q.item_id=i.id)::text AS last_lot_id
    FROM stock.items i WHERE i.active AND i.min_quantity IS NOT NULL ORDER BY i.code`,{type:QueryTypes.SELECT});
   return rows.map(row=>({row,item:presentItem(row)})).filter(({item})=>item.below_min).map(({row,item})=>({key:`critical-stock:${item.id}:${row.last_lot_id??0}`,type:'critical_stock',severity:'warning',
    title:'Kritik stok',text:joinText(`${item.code} ${item.name}`,`kullanılabilir ${item.stock.available}, en az ${item.min_quantity}`),date:null}));
  },
  async calibrations() {
   const {items}=await instruments.list({state:'due'});
   return items.map(item=>{const [severity,title]=CALIBRATION[item.calibration_state], until=item.last_calibration?.valid_until??null;
    return {key:`calibration-${item.calibration_state}:${item.id}:${until??'-'}`,type:'calibration',severity,title,text:joinText(`${item.code} ${item.name}`,until&&'geçerlilik '+trDate(until)),date:until};});
  },
  async quarantineLots() {
   const rows=await query(`SELECT t.id::text AS id,t.gkk_number,t.lot_no,i.code,i.name,t.received_quantity::text AS quantity,to_char(t.received_on,'YYYY-MM-DD') AS date
    FROM stock.lots t JOIN stock.items i ON i.id=t.item_id WHERE t.status='quarantine' ORDER BY t.received_on,t.id`);
   return rows.map(row=>({key:`stock-lot:${row.id}`,type:'stock_lot',severity:'info',title:'Gelen malzeme kalite onayı bekliyor',
    text:joinText(row.gkk_number,`${row.code} ${row.name}`,'lot '+row.lot_no,trimDecimal(row.quantity)+' adet'),date:row.date}));
  },
  async finishedRequests() {
   const rows=await query(`SELECT r.id::text AS id,f.number,l.part_no,w.number AS work_order_number,r.quantity::text AS quantity,to_char(r.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM stock.finished_requests r JOIN stock.finished_lots f ON f.id=r.lot_id JOIN production.work_orders w ON w.id=r.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id
    WHERE r.status='pending' ORDER BY r.id`);
   return rows.map(row=>({key:`finished-request:${row.id}`,type:'finished_request',severity:'info',title:'Bitmiş ürün çekme kalite onayı bekliyor',
    text:joinText(row.number,row.part_no,row.work_order_number,trimDecimal(row.quantity)+' adet'),date:row.date}));
  },
 });
}
