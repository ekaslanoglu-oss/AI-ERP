import test from 'node:test';
import assert from 'node:assert/strict';
import {REPORTS,CODES,cellText,numeric,periods,reportSheets,visibleTables} from '../src/features/reports/definitions.js';
import {columnName,sheetNames,workbook} from '../src/features/reports/xlsx.js';
const definition=key=>REPORTS.find(r=>r.key===key);
test('Tanımlar: tür adları geçerli, sütun ve tablo anahtarları tekrar etmez',()=>{
 const types=new Set(['text','code','number','percent','date','year',...Object.keys(CODES)]);
 for(const report of REPORTS){assert.equal(new Set(report.tables.map(t=>t.key)).size,report.tables.length);
  for(const list of [report.summary,...report.tables.map(t=>t.columns)]){assert.equal(new Set(list.map(c=>c[0])).size,list.length);for(const [,label,type] of list)assert.ok(label&&types.has(type),type);}}
 assert.ok(numeric('percent')&&!numeric('date'));
});
test('Metin: Türkçe sayı ve tarih, boş değer, bilinmeyen kod olduğu gibi',()=>{
 assert.deepEqual([cellText('number','1234.5'),cellText('percent','98.75'),cellText('date','2026-12-05'),cellText('source','incoming'),cellText('source','yeni'),cellText('number',null),cellText('number',0)],
  ['1.234,5','%98,75','05.12.2026','Giriş kontrolü (GKK)','yeni','','0']);
});
test('Hazır dönemler ay ve yıl sınırında doğru',()=>{
 assert.deepEqual(periods('2027-01-15'),[['Bu ay','2027-01-01','2027-01-15'],['Geçen ay','2026-12-01','2026-12-31'],['Bu yıl','2027-01-01','2027-01-15'],['Geçen yıl','2026-01-01','2026-12-31']]);
 assert.equal(periods('2028-03-31')[1][2],'2028-02-29');
});
test('İzin yoksa kişi tablosu ekranda ve Excel\'de yok',()=>{
 const tables={work_orders:{rows:[]},completed:{rows:[]},machines:{rows:[]}},result={from:'2026-12-01',to:'2026-12-31',summary:{},tables};
 assert.ok(!visibleTables(definition('production'),result).some(t=>t.key==='people'));
 assert.ok(!reportSheets(definition('production'),result).some(s=>s.name==='Kişiye göre'));
});
test('Excel: sayfa adları, sütun harfleri, sayı / tarih / yüzde hücreleri; formül gibi görünen metin metindir',()=>{
 assert.deepEqual([columnName(0),columnName(25),columnName(26),columnName(701),columnName(702)],['A','Z','AA','ZZ','AAA']);
 assert.deepEqual(sheetNames(['a/b','A b','x'.repeat(40),'x'.repeat(40)]).map(n=>n.length),[3,5,31,31]);
 const text=new TextDecoder().decode(workbook([{name:'Özet & İş',header:true,rows:[['Ad','Adet'],['=1+1 <b>\u0001',2.5,{date:'2026-12-26'},{percent:12.5},null]]}]));
 assert.ok(text.startsWith('PK')&&text.includes('name="Özet &amp; İş"'));
 assert.ok(text.includes('<t xml:space="preserve">=1+1 &lt;b&gt;</t>')&&!text.includes('<f>'));
 assert.ok(text.includes('<c r="B2"><v>2.5</v></c><c r="C2" s="2"><v>46382</v></c><c r="D2" s="3"><v>0.125</v></c>'));
});
