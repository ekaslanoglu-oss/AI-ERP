import test from 'node:test';
import assert from 'node:assert/strict';
import {createCorrectiveActions} from '../../src/modules/quality/corrective-actions.js';
test('DÖF sorumluları 500 sonrası ve son sayfa',async()=>{
 const tx={};
 const service=createCorrectiveActions({transaction:fn=>fn(tx),query(sql,{transaction,replacements:r}){
  assert.equal(transaction,tx);
  assert.match(sql,/WHERE active ORDER BY full_name,id LIMIT :limit OFFSET :offset/);
  assert.equal(r.limit,3);
  return [501,502,503].slice(r.offset-500,r.offset-500+r.limit).map(id=>({id}));
 }});
 const first=await service.owners({offset:'500',limit:'2'});
 assert.deepEqual(first.items,[{id:501},{id:502}]);
 assert.equal(first.has_more,true);
 assert.equal((await service.owners({offset:'502',limit:'2'})).has_more,false);
 await assert.rejects(service.owners({invalid:'1'}));
});
