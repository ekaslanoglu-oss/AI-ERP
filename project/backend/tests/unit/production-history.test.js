import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {createProductionService} from '../../src/modules/production/service.js';
import {createProductionRepository} from '../../src/modules/production/repository.js';
import {createProductionController} from '../../src/modules/production/controller.js';
import {createProductionRouter} from '../../src/modules/production/routes.js';
const t={};
const repo={transaction:fn=>fn(t),getPart:async()=>({id:'1',revisions:[{id:'7'}]}),
 partOrders:async(part,tx,page)=>{
  assert.equal(tx,t);assert.equal(page.revision,'7');assert.equal(page.limit,3);assert.equal(page.offset,100);
  return ['101','102','103'].map(id=>({id,order_id:id,quantity:'1.0000',unit_price:'secret'}));
 },
 productionRows:async(type,filter)=>filter.id==='999'?[]:[{id:'8',work_order_id:'3',part_id:'1',unit_price:'secret'}]};
const service=createProductionService(repo);
test('Part history beyond 100 respects revision, paging and price isolation',async()=>{
 const page=await service.orderHistory('1',{offset:'100',limit:'2',revision_id:'7'});
 assert.deepEqual(page.items.map(x=>x.id),['101','102']);
 assert.equal(page.has_more,true);
 assert.equal(page.items[0].quantity,'1.0000');
 assert.ok(!JSON.stringify(page).includes('secret'));
 assert.equal((await service.getPart('1',{history:'separate'})).item.orders,undefined);
});
test('Unrelated revisions, invalid filters and missing details fail closed',async()=>{
 await assert.rejects(service.orderHistory('1',{revision_id:'9'}),{code:'INVALID_FILTER'});
 await assert.rejects(service.productionRows('operations',{status:'deleted'}),{code:'INVALID_FILTER'});
 await assert.rejects(service.productionRows('part-revisions',{work_order_id:'1'}),{code:'INVALID_FILTER'});
 await assert.rejects(service.productionRows('operations',{},'999'),{code:'NOT_FOUND'});
});
test('Operation search uses replacements and deterministic ordering',async()=>{
 const db={transaction:repo.transaction,query:async(sql,opts)=>{
  assert.equal(opts.transaction,t);assert.equal(opts.replacements.work,'9');
  assert.equal(opts.replacements.limit,26);assert.ok(!sql.includes('TEST_42'));
  assert.match(sql,/ORDER BY x.work_order_id DESC,x.step_no,x.id/);return [];
 }};
 await createProductionService(createProductionRepository(db)).productionRows('operations',{work_order_id:'9',limit:'25',q:'TEST_42'});
});
test('Office reads enforce the matching permission and never expose pricing',async testCtx=>{
 const app=express(),pass=(_req,_res,next)=>next();
 const requirePermission=code=>(req,res,next)=>req.get('right')===code?next():res.sendStatus(403);
 app.use(createProductionRouter(createProductionController(service,{},{}),{authenticate:pass,guard:pass,requirePermission}));
 const server=app.listen(0,'127.0.0.1');testCtx.after(()=>server.close());await once(server,'listening');
 for(const path of ['/operations','/operations/8','/part-revisions','/part-revisions/8','/parts/1/orders?revision_id=7&limit=2&offset=100']){
  const url='http://127.0.0.1:'+server.address().port+path;
  const op=path.startsWith('/operations');
  const read=ops=>fetch(url,{headers:{right:ops?'production.work-orders.read':'production.parts.read'}});
  assert.equal((await read(!op)).status,403);
  const res=await read(op);assert.equal(res.status,200);assert.ok(!(await res.text()).includes('secret'));
 }
});
