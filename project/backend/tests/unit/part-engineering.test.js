// Parça revizyonu, standart rota, reçete (K-116): girdi şemaları, rota kopyası ve uç izinleri (DB'siz).
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { perPartValue,bomInput,routingInput,revisionCreateInput,revisionObsoleteInput } from '../../src/modules/production/engineering.js';
import { routingSnapshot } from '../../src/modules/production/plan.service.js';
import { templateQuery } from '../../src/modules/production/plan.schemas.js';
import { createProductionRouter } from '../../src/modules/production/routes.js';
import { createProductionController } from '../../src/modules/production/controller.js';
const code=fn=>{try{fn();}catch(error){return error.code??error.message;}return null;};
test('Per-part quantity: positive, at most 4 decimals',()=>{
 assert.equal(perPartValue('0.1200'),'0.12');assert.equal(perPartValue(2),'2');assert.equal(perPartValue(' 1.5 '),'1.5');
 for(const value of ['0','0.0000','-1','1.23456','1,5','abc','',null,'1e3']) assert.equal(code(()=>perPartValue(value)),'INVALID_QUANTITY',String(value));
});
test('Revision input: empty revision is revision-less, obsolete needs a reason',()=>{
 assert.deepEqual(revisionCreateInput({part_id:'5',revision:'  ',notes:''}),{partId:'5',revision:null,notes:null});
 assert.equal(code(()=>revisionCreateInput({part_id:'5',status:'released'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>revisionCreateInput({part_id:'5',revision:'x'.repeat(31)})),'INVALID_REVISION');
 assert.equal(code(()=>revisionObsoleteInput({version:0,reason:'  '})),'REASON_REQUIRED');
 assert.deepEqual(revisionObsoleteInput({version:2,reason:'Yeni resim'}),{version:2,reason:'Yeni resim'});
});
test('BOM input: 1-100 lines, no duplicate item, update requires version',()=>{
 const line={item_id:'7',quantity_per_part:'0.12'};
 assert.deepEqual(bomInput({part_revision_id:'3',lines:[line]}),{partRevisionId:'3',notes:null,lines:[{itemId:'7',quantityPerPart:'0.12',notes:null}]});
 assert.equal(code(()=>bomInput({part_revision_id:'3',lines:[]})),'INVALID_BOM_LINES');
 assert.equal(code(()=>bomInput({part_revision_id:'3',lines:Array.from({length:101},(_,i)=>({item_id:String(i+1),quantity_per_part:'1'}))})),'INVALID_BOM_LINES');
 assert.equal(code(()=>bomInput({part_revision_id:'3',lines:[line,{...line,quantity_per_part:'2'}]})),'DUPLICATE_BOM_ITEM');
 assert.equal(code(()=>bomInput({part_revision_id:'3',lines:[{...line,unit:'m'}]})),'UNKNOWN_FIELD');
 assert.equal(code(()=>bomInput({part_revision_id:'3',lines:['x']})),'INVALID_BOM_LINE');
 assert.equal(code(()=>bomInput({part_revision_id:'3',lines:[line]},{update:true})),'UNKNOWN_FIELD');
 assert.equal(bomInput({version:1,lines:[line]},{update:true}).version,1);
 assert.equal(code(()=>routingInput({part_revision_id:'3'})),'INVALID_WORK_ORDER');
 assert.deepEqual(routingInput({version:0,work_order_id:'9',notes:' '},{update:true}),{version:0,workOrderId:'9',notes:null});
});
test('Plan template accepts routing source without source_id',()=>{
 assert.deepEqual(templateQuery({source:'routing'}),{source:'routing',method:null,firstArticle:false});
 assert.equal(code(()=>templateQuery({source:'routing',source_id:'4'})),'INVALID_FILTER');
});
test('Routing snapshot drops runtime fields and characteristic ids',()=>{
 const [op]=routingSnapshot([{id:'11',step_no:1,execution:'in_house',operation_type_id:'2',operation_type_name:'Freze',operation_type_code:null,process_type_id:null,
  machine_group_id:'4',machine_group_name:'5 eksen',machine_id:null,description:'Kaba',document_no:'PRT-1',planned_quantity:'10.0000',notes:null,process_standard:null,
  status:'completed',started_at:new Date(),sheet:null,characteristics:[{id:'99',balloon_no:'1',description:'Ø12',kind:'variable',nominal:'12',lower:'-0.01',upper:'0.01',unit:'mm',instrument:'Mikrometre',critical:true}],
  first_piece_waived:true,first_articles_join:false}]);
 assert.equal(op.operation_type_name,'Freze');assert.equal(op.machine_group_name,'5 eksen');
 for(const key of ['id','status','started_at','first_piece_waived']) assert.ok(!(key in op),key);
 assert.ok(!('id' in op.characteristics[0]));
});
test('Engineering commands need their manage permission; reads need parts read',async t=>{
 const app=express(),pass=(_req,_res,next)=>next(),calls=[];
 const requirePermission=permission=>(req,res,next)=>req.get('right')===permission?next():res.status(403).json({error:'FORBIDDEN'});
 const engineering=new Proxy({},{get:(_target,name)=>async()=>{calls.push(name);return name.startsWith('list')?{items:[]}:name==='requirements'?{item:{lines:[]}}:{status:200,body:{id:'1'}};}});
 app.use(express.json());
 app.use(createProductionRouter(createProductionController({},{},{},null,null,null,engineering),{authenticate:pass,guard:pass,requirePermission}));
 const server=app.listen(0,'127.0.0.1');t.after(()=>server.close());await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const cases=[['POST','/part-revisions','production.part-revisions.manage'],['POST','/part-revisions/1/actions/release','production.part-revisions.manage'],
  ['POST','/part-revisions/1/actions/obsolete','production.part-revisions.manage'],['POST','/routings','production.routings.manage'],
  ['POST','/routings/1/actions/update','production.routings.manage'],['POST','/boms','production.boms.manage'],['POST','/boms/1/actions/update','production.boms.manage'],
  ['GET','/routings','production.parts.read'],['GET','/boms/1','production.parts.read'],['GET','/work-orders/1/material-requirements','production.work-orders.read']];
 for(const [method,path,right] of cases){
  const send=permission=>fetch(base+path,{method,headers:{right:permission,'Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})});
  assert.equal((await send('production.parts.read'===right?'production.work-orders.read':'production.parts.read')).status,403,path);
  assert.equal((await send(right)).status,200,path);
 }
 // Atla / aktar hâlâ uygulanmadı (Q15); bilinmeyen revizyon eylemi 404.
 assert.equal((await fetch(base+'/operations/1/actions/skip',{method:'POST',headers:{right:'production.work-orders.read'}})).status,501);
 assert.equal((await fetch(base+'/part-revisions/1/actions/delete',{method:'POST',headers:{right:'production.part-revisions.manage'}})).status,404);
 assert.equal(calls.length,10);
});
