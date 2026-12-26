// Zildeki bildirimler (K-134). Görevler, iç talepler ve tercihler ekranları PLANLANDI (pages/).
// Bildirim türü → açılacak ekran (App.jsx menü anahtarı).
export const VIEWS=Object.freeze({work_order_overdue:'work-orders',work_order_due_soon:'work-orders',shop_entry:'shop-floor',first_piece:'shop-floor',operation_skip:'work-orders',external_receipt:'external',
 stock_lot:'stock',finished_request:'stock',shipment_approval:'shipments',nonconformance:'nonconformances',complaint_due:'complaints',complaint_overdue:'complaints',calibration:'stock',supplier_certificate:'suppliers',supplier_approval:'suppliers',
 critical_stock:'stock',breakdown:'maintenance',
 training_evaluation:'trainings',training_plan:'trainings',training_due:'trainings',training_overdue:'trainings',training_missing:'trainings'});
// Zilin üstündeki sayı.
export const badgeText=count=>count>99?'99+':String(count);
// Okundu yapılan anahtarlar listede işaretlenir (sunucu yanıtı beklenirken ekran hemen güncellenir).
export const markLocally=(data,keys)=>{const set=new Set(keys), items=data.items.map(item=>set.has(item.key)?{...item,read:true}:item);return {...data,items,unread:items.filter(item=>!item.read).length};};
