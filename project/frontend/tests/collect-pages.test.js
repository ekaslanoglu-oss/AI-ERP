import test from 'node:test';
import assert from 'node:assert/strict';
import {collectPages,collectInbox} from '../src/lib/collect-pages.js';

test('Boş aday sayfası listeyi bitirmez',async()=>{
 const result=await collectPages(async offset=>offset===0?{items:[],next_offset:300}:{items:[{id:301}],next_offset:null});
 assert.deepEqual(result.items,[{id:301}]);
});
test('Tedarikçi ve dış proses listeleri farklı devam işaretlerini kullanır',async()=>{
 for(const type of ['total','has_more']){
  const page=await collectPages(async offset=>({
   [type]:type==='total'?101:!offset,
   items:Array.from({length:offset?1:100},(_,i)=>({id:offset+i+1}))
  }));
  assert.equal(page.items.at(-1).id,101);
 }
});
test('İlerlemeyen sayfada sonsuz döngü oluşmaz',async()=>{
 await assert.rejects(collectPages(async()=>({items:[],next_offset:0})),/tamamlanamadı/);
});
test('Kalite kuyruklarında aynı kimlikli farklı kayıtlar korunur',async()=>{
 const page=await collectInbox(async offset=>({entries:[{id:1}],setups:[{id:offset+1}],nonconformances:offset?[]:[{id:1}],next_offset:offset?null:200}));
 assert.deepEqual(page,{entries:[{id:1}],setups:[{id:1},{id:201}],nonconformances:[{id:1}]});
});
test('Sonraki sayfa hata verince kısmi sonuç başarı sayılmaz',async()=>{
 await assert.rejects(collectPages(async offset=>{if(offset)throw Error('bağlantı');return {items:[{id:1}],has_more:true};}),/bağlantı/);
});
