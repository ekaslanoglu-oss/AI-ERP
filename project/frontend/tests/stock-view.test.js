import test from 'node:test';
import assert from 'node:assert/strict';
import {calibrationDate,ledgerPage,latestRequest} from '../src/lib/stock-view.js';
test('Ay sonu bir sonraki aya taşmaz',()=>{
 assert.equal(calibrationDate('2026-01-31',1),'2026-02-28');
 assert.equal(calibrationDate('2028-01-31',1),'2028-02-29');
 assert.equal(calibrationDate('2028-02-29',12),'2029-02-28');
 assert.equal(calibrationDate('2026-12-15',3),'2027-03-15');
});
test('Boş tarih hesap hatası üretmez',()=>{
 assert.equal(calibrationDate('',1),'');
 assert.equal(calibrationDate('invalid',1),'');
});
test('Hareketler aynı filtre ve sırada eklenir',()=>{
 const filters={item_id:'1'};
 const start=ledgerPage(null,{items:[1]},filters,0);
 assert.deepEqual(ledgerPage(start,{items:[2]},filters,1).items,[1,2]);
 assert.throws(()=>ledgerPage(start,{items:[2]},filters,2));
});
test('Malzeme değişince eski hareketlerle birleşmez',()=>{
 const filters={item_id:'1'};
 const start=ledgerPage(null,{items:[1]},filters,0);
 filters.item_id='2';
 assert.throws(()=>ledgerPage(start,{items:[2]},filters,1));
 assert.deepEqual(ledgerPage(start,{items:[2]},filters,0).items,[2]);
});
test('Gecikmiş cihaz yanıtı son seçimi değiştiremez',()=>{
 const begin=latestRequest(),first=begin(),last=begin();
 assert.equal(first(),false);
 assert.equal(last(),true);
 begin();
 assert.equal(last(),false);
});
