// Raporların başlıkları, sütunları ve sırası (K-137). Ekran, yazdırma ve Excel aynı tanımı kullanır; sütun eklemek, çıkarmak ya da adını değiştirmek için tek yer burasıdır.
// Sütun: [alan, başlık, tür]. Tür: text, code (satır bölünmez), number, percent, date ya da aşağıdaki CODES anahtarı.
export const CODES=Object.freeze({
 delivery:{on_time:'Zamanında',late:'Geç',no_due_date:'Termin yok'},
 workOrder:{planned:'Planlandı',released:'Üretimde',completed:'Tamamlandı',cancelled:'İptal'},
 source:{first_piece:'İlk parça kontrolü',production:'Üretim',inspection:'Kontrol',incoming:'Giriş kontrolü (GKK)',customer_return:'Müşteri iadesi',quality_hold:'Kalite blokajı',customer_inspection:'Müşteri muayenesi'},
 disposition:{scrap:'Hurda',rework:'Yeniden işlem',use_as_is:'Olduğu gibi kullan (sapma)',return:'İade'},
 nonconformance:{open:'Karar bekliyor',rework:'Yeniden işlemde',closed:'Kapandı'},
 capa:{open:'Açık',closed:'Kapandı'},
 customerReturn:{registered:'Kayıtlı',received:'Teslim alındı',closed:'Kapandı'},
 approval:{approved:'Onaylı',conditional:'Şartlı onaylı',not_approved:'Onaysız',expired:'Onay süresi doldu'},
 receipt:{material:'Malzeme',external:'Dış proses'},
 movement:{receipt:'Mal kabul',issue:'Üretime verildi',return:'Üretimden iade',adjustment:'Sayım düzeltmesi',scrap:'Hurda',transfer_out:'Transfer çıkışı',transfer_in:'Transfer girişi'},
});
const CUSTOMER=[['customer_code','Müşteri kodu','code'],['customer','Müşteri','text']];
export const REPORTS=Object.freeze([
 {key:'delivery',title:'Termin raporu',help:'Siparişler zamanında gitti mi, geciken ne var?',
  summary:[['shipped','Sevkiyat','number'],['on_time','Zamanında','number'],['late','Geç','number'],['no_due_date','Termini olmayan','number'],['on_time_rate','Zamanında teslim','percent'],
   ['overdue_now','Bugün geciken kalem','number'],['waiting_now','Günü gelmemiş kalem','number']],
  tables:[
   {key:'open_lines',title:'Gitmemiş kalemler',note:'Termini dönem sonuna kadar olan, tamamı gitmemiş kalemler. Gecikme bugüne göredir; müşteriden iade gelen adet yeniden gidecek sayılır.',columns:[['work_order','İş emri','code'],...CUSTOMER,
    ['customer_po','Müşteri PO','text'],['part_no','Parça no','code'],['quantity','Sipariş adedi','number'],['shipped_quantity','Giden','number'],['remaining','Kalan','number'],['original_due_date','İlk termin','date'],['due_date','Termin','date'],['days_late','Gecikme (gün)','number']]},
   {key:'customers',title:'Müşteriye göre',columns:[...CUSTOMER,['shipped','Sevkiyat','number'],['on_time','Zamanında','number'],['late','Geç','number'],['no_due_date','Termini olmayan','number'],['on_time_rate','Zamanında teslim','percent']]},
   {key:'shipments',title:'Dönemdeki sevkiyatlar',columns:[['number','Sevkiyat no','code'],['shipped_on','Sevk günü','date'],['work_order','İş emri','code'],...CUSTOMER,['customer_po','Müşteri PO','text'],['part_no','Parça no','code'],
    ['quantity','Adet','number'],['due_date','Termin','date'],['days_late','Gecikme (gün)','number'],['result','Sonuç','delivery']]}]},
 {key:'production',title:'Üretim raporu',help:'Atölyede ne kadar parça işlendi, ne kadarı hatalı?',
  summary:[['work_orders','İşlenen iş emri','number'],['processed','İşlenen parça','number'],['nonconforming','Hatalı parça','number'],['completed','Tamamlanan iş emri','number'],['completed_quantity','Tamamlanan adet','number']],
  tables:[
   {key:'work_orders',title:'İş emrine göre',note:'İşlenen adet: en çok parça işlenen adımın adedi. Bir parça her adımda yeniden sayılmaz.',columns:[['work_order','İş emri','code'],['customer_code','Müşteri kodu','code'],['part_no','Parça no','code'],['part_name','Parça adı','text'],
    ['quantity','İş emri adedi','number'],['processed','İşlenen','number'],['nonconforming','Hatalı','number'],['status','Durum','workOrder'],['completed_on','Tamamlandı','date']]},
   {key:'completed',title:'Dönemde tamamlananlar',columns:[['work_order','İş emri','code'],['customer_code','Müşteri kodu','code'],['part_no','Parça no','code'],['quantity','İş emri adedi','number'],['completed_quantity','Tamamlanan adet','number'],['completed_on','Tamamlandı','date']]},
   {key:'machines',title:'Tezgâha göre',note:'Adım adedidir: aynı parça iki tezgâhta işlendiyse ikisinde de sayılır.',columns:[['machine_code','Tezgâh kodu','code'],['machine','Tezgâh','text'],['work_orders','İş emri','number'],['entries','Kayıt','number'],['good','Sağlam','number'],['nonconforming','Hatalı','number'],['nonconforming_rate','Hatalı oranı','percent']]},
   {key:'people',title:'Kişiye göre',note:'Adım adedidir. Bu tabloyu yalnız "Üretim raporunda kişi dökümünü görme" izni olanlar görür.',columns:[['person','Kişi','text'],['work_orders','İş emri','number'],['entries','Kayıt','number'],['good','Sağlam','number'],['nonconforming','Hatalı','number'],['nonconforming_rate','Hatalı oranı','percent']]}]},
 {key:'quality',title:'Kalite raporu',help:'Uygunsuzluklar, müşteri iadeleri ve DÖF.',
  summary:[['nonconformances','Uygunsuzluk raporu','number'],['open_nonconformances','Bunlardan açık olan','number'],['nonconforming_quantity','Uygunsuz adet','number'],['defect_rate','Hatalı parça oranı','percent'],['returns','Müşteri iadesi','number'],
   ['returned_quantity','İade edilen adet','number'],['return_rate','İade oranı','percent'],['capa_opened','Açılan DÖF','number'],['capa_closed','Kapanan DÖF','number'],['capa_overdue','Bugün geciken DÖF','number']],
  tables:[
   {key:'sources',title:'Nerede bulundu',columns:[['key','Kaynak','source'],['count','Rapor','number']]},
   {key:'dispositions',title:'Verilen karar',columns:[['key','Karar','disposition'],['count','Rapor','number']]},
   {key:'parts',title:'Parçaya göre',columns:[['part_no','Parça no','code'],['count','Rapor','number'],['quantity','Uygunsuz adet','number']]},
   {key:'nonconformances',title:'Uygunsuzluk raporları',columns:[['number','Rapor no','code'],['detected_on','Tarih','date'],['work_order','İş emri','code'],['part_no','Parça no','code'],['source','Kaynak','source'],['quantity','Adet','number'],['description','Açıklama','text'],['disposition','Karar','disposition'],['status','Durum','nonconformance']]},
   {key:'corrective_actions',title:'Dönemde açılan DÖF',columns:[['number','DÖF no','code'],['opened_on','Açıldı','date'],['title','Konu','text'],['owner','Sorumlu','text'],['due_date','Termin','date'],['status','Durum','capa'],['closed_on','Kapandı','date']]},
   {key:'returns',title:'Müşteri iadeleri',columns:[['number','İade no','code'],['opened_on','Tarih','date'],['customer_code','Müşteri kodu','code'],['part_no','Parça no','code'],['shipment','Sevkiyat no','code'],['quantity','Adet','number'],['reason','Neden','text'],['status','Durum','customerReturn']]}]},
 {key:'suppliers',title:'Tedarikçi raporu',help:'Dönemde malzeme ya da dış proses gelen tedarikçiler.',
  summary:[['suppliers','Tedarikçi','number'],['receipts','Gelen','number'],['on_time','Zamanında','number'],['late','Geç','number'],['pending_quality','Kalite kararı bekleyen','number']],
  tables:[
   {key:'suppliers',title:'Tedarikçiye göre',note:'Oranlar yıllık tedarikçi değerlendirmesiyle aynı hesaptır. Beklenen tarihi yazılmamış gelişler teslim oranına girmez.',columns:[['code','Kod','code'],['supplier','Tedarikçi','text'],['approval','Onay','approval'],['material_receipts','Malzeme','number'],['external_receipts','Dış proses','number'],
    ['on_time','Zamanında','number'],['late','Geç','number'],['delivery_rate','Teslim oranı','percent'],['decided_quantity','Karar verilen miktar','number'],['rejected_quantity','Reddedilen','number'],['quality_rate','Kalite oranı','percent'],['pending_quality','Karar bekleyen','number'],
    ['score_year','Puan yılı','year'],['score','Son puan','number'],['grade','Sınıf','text']]},
   {key:'late',title:'Geç gelenler',columns:[['code','Kod','code'],['supplier','Tedarikçi','text'],['kind','Tür','receipt'],['number','GKK / gönderim no','code'],['expected_on','Beklenen','date'],['received_on','Geldi','date'],['days_late','Gecikme (gün)','number']]}]},
 {key:'stock',title:'Stok raporu',help:'Dönem başında ne vardı, ne girdi, ne çıktı, ne kaldı? Yalnız miktar.',
  summary:[['moved_items','Hareket gören kart','number'],['movements','Hareket','number'],['receipts','Mal kabul','number'],['issues','Üretime verme','number'],['scraps','Hurda','number']],
  tables:[
   {key:'items',title:'Stok kartına göre',note:'Dönem sonu miktarına kalite kararı bekleyen ve iş emrine ayrılmış malzeme de dahildir.',columns:[['code','Kod','code'],['name','Ad','text'],['kind','Tür','text'],['unit','Birim','text'],['opening','Dönem başı','number'],['received','Giren','number'],['issued','Üretime verilen','number'],['returned','Üretimden iade','number'],
    ['scrapped','Hurda','number'],['adjusted','Sayım düzeltmesi','number'],['in_transfer','Transfer','number'],['closing','Dönem sonu','number'],['min_quantity','En az','number']]},
   {key:'finished',title:'Bitmiş ürün deposu (bugün)',columns:[['number','Lot no','code'],['part_no','Parça no','code'],['work_order','İş emri','code'],['stored_on','Depoya girdi','date'],['quantity','Giren','number'],['issued','Çıkan','number'],['rejected','Reddedilen','number'],['on_hand','Kalan','number']]},
   {key:'semi_finished',title:'Yarı mamul deposu (bugün)',columns:[['part_no','Parça no','code'],['work_order','İş emri','code'],['stored_on','Depoya girdi','date'],['quantity','Giren','number'],['issued','Çıkan','number'],['on_hand','Kalan','number']]},
   {key:'movements',title:'Hareketler',columns:[['day','Tarih','date'],['code','Kod','code'],['name','Ad','text'],['kind','Hareket','movement'],['gkk_number','GKK no','code'],['lot_no','Parti no','text'],['quantity','Miktar','number'],['unit','Birim','text'],['work_order','İş emri','code'],['reason','Açıklama','text']]}]},
]);
const empty=value=>value===null||value===undefined||value==='';
export const numeric=type=>['number','percent','year'].includes(type);
export const dayText=value=>value.split('-').reverse().join('.');
// Ekranda ve çıktıda görünen metin.
export function cellText(type,value) {
 if(empty(value)) return '';
 if(type==='date') return dayText(value);
 if(type==='number') return Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
 if(type==='percent') return '%'+Number(value).toLocaleString('tr-TR',{maximumFractionDigits:2});
 return CODES[type]?.[value]??String(value);
}
// Hazır dönemler; today 'YYYY-MM-DD' (İstanbul).
export function periods(today) {
 const [year,month]=today.split('-').map(Number), iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
 return [['Bu ay',iso(year,month-1,1),today],['Geçen ay',iso(year,month-2,1),iso(year,month-1,0)],['Bu yıl',iso(year,0,1),today],['Geçen yıl',iso(year-1,0,1),iso(year-1,11,31)]];
}
// Yanıtta gelen tablolar (izin yoksa kişi tablosu gelmez).
export const visibleTables=(definition,result)=>definition.tables.filter(table=>result.tables[table.key]);
// Excel sayfaları: ilk sayfa özet, sonra her tablo bir sayfa.
export function reportSheets(definition,result) {
 const cell=(type,value)=>empty(value)?null:type==='date'?{date:value}:type==='percent'?{percent:Number(value)}:type==='year'||type==='number'?Number(value):cellText(type,value);
 return [{name:'Özet',rows:[[definition.title],['Dönem',{date:result.from},{date:result.to}],[],...definition.summary.map(([key,label,type])=>[label,cell(type,result.summary[key])])]},
  ...visibleTables(definition,result).map(table=>({name:table.title,header:true,rows:[table.columns.map(([,label])=>label),...result.tables[table.key].rows.map(row=>table.columns.map(([key,,type])=>cell(type,row[key])))]}))];
}
