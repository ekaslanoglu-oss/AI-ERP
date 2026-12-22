import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveRoute} from '../src/app/navigation.js';
import {centerSections} from '../src/features/backups/center-view.js';
const read = hash=>resolveRoute(hash,['home','def:units','backups','orders','quotes','corrective-actions','work-orders','nonconformances','control-plans','customers','suppliers','fai-reports','shop-floor'],centerSections.map(s=>s.id));
test('Yetkisiz veya bozuk rota ana sayfaya gider',()=>{
 for(const hash of ['/erp/users','/erp/%zz','','/erp/constructor'])assert.equal(read(hash).path,'/erp/home');
});
test('Tanım anahtarları korunur',()=>assert.equal(read('/erp/def%3Aunits').view,'def:units'));
test('Merkez sekmeleri ve geçersiz sekme',()=>{
 for(const {id} of centerSections)assert.equal(read('/erp/backups/'+id).section,id);
 assert.equal(read('/erp/backups/delete').path,'/erp/backups');
});
test('Detaylar yalnız desteklenen kayıt anahtarlarını alır',()=>{
 for(const key of ['orders','quotes','corrective-actions','work-orders','nonconformances','control-plans','customers','suppliers','fai-reports','shop-floor']){
  for(const id of ['27','574392b5-7374-4139-b47a-853c3c661fa2'])assert.equal(read('/erp/'+key+'/'+id).id,id);
  for(const id of ['../x','23/x','%2F','undefined'])assert.equal(read('/erp/'+key+'/'+id).id,null);
 }
});
test('Eski bağlantılar ve doğrudan adresler aynı rota olur',()=>{
 assert.equal(read('#/backups/history').path,'/erp/backups/history');
 assert.equal(read('/erp/def%3Aunits').path,'/erp/def%3Aunits');
 assert.equal(read('/erp/backups/overview').path,'/erp/backups');
});
test('Alt ekranlar modül sınırından çıkmaz',()=>{
 for(const [key,part] of [['stock','lots'],['maintenance','orders'],['external','history'],['planning','calendar'],['shop-floor','pin']]){
  const parse=part=>resolveRoute('/erp/'+key+'/'+part,[key],[]);
  assert.equal(parse(part).path,'/erp/'+key+'/'+part);
  assert.equal(parse('other').path,'/erp/'+key);
 }
});
