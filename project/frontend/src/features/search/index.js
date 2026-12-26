// Genel arama (K-135): kayıt türü → [listede görünen ad, açılacak ekran (App.jsx menü anahtarı)].
export const RECORDS=Object.freeze({work_order:['İş emri','work-orders'],part:['Parça','parts'],customer:['Müşteri','customers'],order:['Sipariş','orders'],quote:['Teklif','quotes'],shipment:['Sevkiyat','shipments'],
 return:['Müşteri iadesi','returns'],dispatch:['Dış proses gönderimi','external'],stock_item:['Stok kartı','stock'],stock_lot:['Malzeme lotu (GKK)','stock'],instrument:['Ölçüm aleti','stock'],
 supplier:['Tedarikçi','suppliers'],purchase_order:['Satın alma siparişi','purchase-orders'],nonconformance:['Uygunsuzluk','nonconformances'],corrective_action:['DÖF','corrective-actions'],
 fai_report:['FAI raporu','fai-reports'],document:['Doküman','documents'],audit:['Denetim','audits'],complaint:['Müşteri şikâyeti','complaints'],risk:['Risk / fırsat','risks'],scrap:['Hurda','scrap']});
const fold=value=>value.toLocaleLowerCase('tr-TR');
// Menüdeki ekranlar (adına göre).
export const findScreens=(screens,text)=>text?screens.filter(([,label,group])=>fold(label+' '+group).includes(fold(text))).slice(0,5):[];
// Listede ok tuşlarıyla gezilen düz sıra: önce kayıtlar, sonra ekranlar. Kişinin menüsünde olmayan ekranın kaydı gösterilmez.
export const flatResults=(groups,screens,canOpen)=>[
 ...groups.filter(g=>RECORDS[g.type]&&canOpen(RECORDS[g.type][1])).flatMap(g=>g.items.map((item,i)=>({key:g.type+':'+item.id,heading:i===0?RECORDS[g.type][0]:null,more:g.more&&i===g.items.length-1,view:RECORDS[g.type][1],record:{type:g.type,...item}}))),
 ...screens.map(([key,label,group],i)=>({key:'screen:'+key,heading:i===0?'Ekranlar':null,view:key,label,group}))];
