import { hit,searchRows } from '../../core/search.js';
// Depo kayıtlarında arama (K-135; salt okuma).
export const createStockSearch=db=>Object.freeze({
 items:async input=>(await searchRows(db,{from:'stock.items i',id:'i.id',head:'i.code',select:'i.name,i.material_grade,i.dimensions,i.active',texts:['i.name','i.material_grade','i.dimensions']},input))
  .map(row=>hit(row,row.name,row.material_grade,row.dimensions,!row.active&&'pasif')),
 lots:async input=>(await searchRows(db,{from:'stock.lots t JOIN stock.items i ON i.id=t.item_id',id:'t.id',head:'t.gkk_number',select:'t.lot_no,i.code,i.name',
  texts:['t.lot_no','t.heat_no','t.certificate_no','t.waybill_no','i.code','i.name']},input)).map(row=>hit(row,`${row.code} ${row.name}`,'lot '+row.lot_no)),
 instruments:async input=>(await searchRows(db,{from:'stock.instruments x',id:'x.id',head:'x.code',select:'x.name,x.serial_no,x.status',texts:['x.name','x.kind','x.serial_no','x.brand_model']},input))
  .map(row=>hit(row,row.name,row.serial_no,row.status==='scrapped'&&'hurda')),
});
