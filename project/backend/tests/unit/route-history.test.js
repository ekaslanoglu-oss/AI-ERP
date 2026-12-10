import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import express from 'express';
import {createPlanService} from '../../src/modules/production/plan.service.js';
import {createPlanRepository} from '../../src/modules/production/plan.repository.js';
import {templateQuery} from '../../src/modules/production/plan.schemas.js';
import {createProductionController} from '../../src/modules/production/controller.js';
import {createProductionRouter} from '../../src/modules/production/routes.js';
const tx={};
const source={id:'2',number:'W2',version:3,first_article_required:false,status:'completed',cost:123};
const steps=[{step_no:1,execution:'in_house',operation_type_id:'1',machine_id:'4',first_piece_waived:true,
 planned_quantity:'7',sheet:{tools:[{item_id:'8',code:'KT'}]}},
 {step_no:2,execution:'in_house',operation_type_id:'2'},
 {step_no:3,execution:'external_process',process_type_id:'3',process_standard:'X'}];
const repo={transaction:f=>f(tx),getPlan:async()=>({part_revision_id:'10',quantity:'25',line_processes:[{process_type_id:'3',standard:'Y'}]}),
 routeHistory:async()=>[source,{id:'1'}],
 previousWorkOrder:async(id,rev,t,selected)=>{
  assert.equal(id,'5');assert.equal(rev,'10');assert.equal(t,tx);return selected==='2'||!selected?source:null;
 },operations:async()=>steps,toolItems:async()=>[],lookup:async()=>({
 types:new Map([['1',{active:true,in_house_allowed:true}]]),processes:new Map([['3',{active:true}]]),machines:new Map(),groups:new Map()})};
const plan=createPlanService(repo,{});
test('History only exposes plan metadata, with paging',async()=>{
 const page=await plan.routeHistory('5',{limit:'1'});
 assert.equal(page.items.length,1);assert.equal(page.has_more,true);assert.ok(!('cost' in page.items[0]));
 await assert.rejects(plan.routeHistory('5',{part_revision_id:'2'}),{code:'INVALID_FILTER'});
});
test('Explicit source requires an eligible work order. No fallback',async()=>{
 for(const q of [{source:'method',method:'purchase',source_id:'2'},{source:'previous',source_id:'0'}])
  assert.throws(()=>templateQuery(q),{code:'INVALID_FILTER'});
 await assert.rejects(plan.template('5',{source:'previous',source_id:'9'}),{code:'NOT_FOUND'});
});
test('Preview preserves original, clears waiver, flags inactive steps, machines, tools and mismatched standards',async()=>{
 const before=JSON.stringify(steps);
 const {item}=await plan.template('5',{source:'previous',source_id:'2'});
 assert.equal(item.operations.length,2);assert.equal(item.warnings.length,4);
 assert.equal(item.operations[0].machine_id,null);assert.equal(item.operations[0].planned_quantity,'25');
 assert.equal(item.operations[0].first_piece_waived,false);assert.equal(JSON.stringify(steps),before);
 assert.deepEqual((await plan.template('5',{source:'previous'})).item,item);
});
test('Both SQL reads bind revision and exclude target in the supplied transaction',async()=>{
 let calls=0;
 const db={query:async(sql,opts)=>{
  assert.match(sql,/w.part_revision_id=CAST\(:partRevisionId AS bigint\)/);
  assert.match(sql,/w.id<>CAST\(:workOrderId AS bigint\)/);
  assert.equal(opts.transaction,tx);assert.equal(opts.replacements.partRevisionId,'10');
  if(++calls===2)assert.equal(opts.replacements.sourceId,'2');return [];
 }};
 const r=createPlanRepository(db);
 await r.routeHistory('5','10',{offset:0,limit:10},tx);
 await r.previousWorkOrder('5','10',tx,'2');assert.equal(calls,2);
});
test('History is protected by the existing plan update permission',async t=>{
 const app=express(),pass=(_req,_res,next)=>next();
 const requirePermission=code=>(req,res,next)=>req.get('right')===code?next():res.sendStatus(403);
 app.use(createProductionRouter(createProductionController({},plan,{}),{guard:pass,authenticate:pass,requirePermission}));
 const server=app.listen(0,'127.0.0.1');t.after(()=>server.close());await once(server,'listening');
 const get=action=>fetch('http://127.0.0.1:'+server.address().port+'/work-orders/5/route-history',{headers:{right:'production.work-orders.'+action}});
 assert.equal((await get('read')).status,403);assert.equal((await get('update')).status,200);
});
