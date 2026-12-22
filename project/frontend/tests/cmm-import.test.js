import test from 'node:test';
import assert from 'node:assert/strict';
import {detectDelimiter,parseDelimited,numberValue,balloonValue,readReport,applyMapping} from '../src/features/quality/cmm-import.js';

const characteristics=[{id:'11',balloon_no:'1',kind:'variable'},{id:'12',balloon_no:'2',kind:'variable'},{id:'13',balloon_no:'3',kind:'attribute'},{id:'14',balloon_no:'4A',kind:'variable'}];

test('CMM raporu: ayırıcı bulunur, tırnaklı hücre okunur, boş satır atılır',()=>{
 assert.equal(detectDelimiter('a\tb\nc\td'),'tab');
 assert.equal(detectDelimiter('a;b\n1,5;2'),'semicolon');
 assert.equal(detectDelimiter('a,b'),'comma');
 assert.deepEqual(parseDelimited('\uFEFFBalon;Ölçülen\n\n"B1";"20,012"\nB2;"x;y"\n','auto'),[['Balon','Ölçülen'],['B1','20,012'],['B2','x;y']]);
});

test('CMM raporu: ondalık işareti ve balon öneki',()=>{
 assert.equal(numberValue('20,012','comma'),'20.012');
 assert.equal(numberValue('1.020,5','comma'),'1020.5');
 assert.equal(numberValue(' -0.004 ','dot'),'-0.004');
 assert.equal(numberValue('20,012','dot'),'20012');
 assert.equal(numberValue('OK','dot'),null);
 assert.equal(balloonValue('Balon 12','balon'),'12');
 assert.equal(balloonValue('B4A','B'),'4A');
 assert.equal(balloonValue('7',null),'7');
});

test('CMM raporu: başlık adıyla eşleme, eşleşmeyen / nitel / geçersiz / tekrarlı / eksik ayrı listelenir',()=>{
 const rows=parseDelimited('Rapor: PRT-500\nÖzellik\tNominal\tÖlçülen\nB1\t20\t20,012\nB3\t\t1\nB9\t5\t5,1\nB2\t10\tyok\nb1\t20\t20,1\nB4a\t3\t3,004','tab');
 const mapping={header_row:2,balloon_column:'özellik',value_column:'ÖLÇÜLEN',balloon_prefix:'B',decimal_separator:'comma'};
 const result=applyMapping(rows,mapping,characteristics);
 assert.deepEqual(result.values,{'11':'20.012','14':'3.004'});
 assert.deepEqual([result.matched,result.unmatched,result.attributes,result.duplicates,result.missing],[2,['9'],['3'],['1'],['2']]);
 assert.deepEqual(result.invalid,[{balloon:'2',value:'yok'}]);
});

test('CMM raporu: başlıksız şablon sütun numarasıyla; başlık bulunamazsa hata',()=>{
 const rows=parseDelimited('1,20.01\n2,9.99','comma');
 assert.deepEqual(applyMapping(rows,{header_row:null,balloon_column:'1',value_column:'2',decimal_separator:'dot'},characteristics).values,{'11':'20.01','12':'9.99'});
 assert.match(applyMapping(rows,{header_row:1,balloon_column:'Balon',value_column:'Değer',decimal_separator:'dot'},characteristics).error,/"Balon" ve "Değer"/);
 assert.match(applyMapping(rows,{header_row:9,balloon_column:'a',value_column:'b',decimal_separator:'dot'},characteristics).error,/9\. satır/);
});

test('CMM raporu: şablon denemesi satırları okur, balonu boş satır atılır',()=>{
 const rows=parseDelimited('No;Değer\nB1;1,5\n;9\nB2;x','semicolon');
 assert.deepEqual(readReport(rows,{header_row:1,balloon_column:'No',value_column:'Değer',balloon_prefix:'B',decimal_separator:'comma'}).rows,
  [{balloon:'1',raw:'1,5',value:'1.5'},{balloon:'2',raw:'x',value:null}]);
});
