import { hit,searchRows } from '../../core/search.js';
// Satın alma kayıtlarında arama (K-135; salt okuma). Fiyat gösterilmez.
export const createPurchasingSearch=db=>Object.freeze({
 suppliers:async input=>(await searchRows(db,{from:'purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id',id:'s.id',head:'s.code',select:'p.legal_name AS name,s.active',texts:['p.legal_name']},input))
  .map(row=>hit(row,row.name,!row.active&&'pasif')),
 orders:async input=>(await searchRows(db,{from:'purchasing.orders o JOIN purchasing.suppliers s ON s.id=o.supplier_id JOIN accounting.parties p ON p.id=s.party_id',id:'o.id',head:'o.number',select:'p.legal_name AS name,o.status',
  texts:['s.code','p.legal_name',`(SELECT string_agg(concat_ws(' ',i.code,i.name,l.description,w.number),' ') FROM purchasing.order_lines l LEFT JOIN stock.items i ON i.id=l.item_id
   LEFT JOIN production.work_orders w ON w.id=l.work_order_id WHERE l.order_id=o.id)`]},input)).map(row=>hit(row,row.name,row.status==='cancelled'&&'iptal')),
});
