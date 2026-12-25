import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {countDifference,checkTransfer} from '../../src/modules/stock/documents.js';
import {createStockRouter} from '../../src/modules/stock/routes.js';

const lot={location_id:'1',last_move:'4',balance:'3.0001',reserved:'0',status:'released'};
const doc={location_id:'1',movement_id:'4',system_qty:'3.0001',counted_qty:'3',reason:'Eksik'};
test('Count preserves precision and requires a reason only for differences',()=>{
 assert.equal(countDifference(lot,doc),'-0.0001');
 assert.equal(countDifference(lot,{...doc,counted_qty:lot.balance,reason:null}),'0');
 assert.throws(()=>countDifference(lot,{...doc,reason:' '}),{code:'REASON_REQUIRED'});
});
test('Count approval rejects changed lots and protects reservations',()=>{
 for(const change of [{last_move:'5'},{balance:'4'},{location_id:'2'}])
  assert.throws(()=>countDifference({...lot,...change},doc),{code:'COUNT_CHANGED'});
 assert.throws(()=>countDifference({...lot,reserved:lot.balance},doc),{code:'STOCK_RESERVED'});
});
test('Transfer requires an entire released, unreserved lot and a different shelf',()=>{
 checkTransfer(lot,'2',lot.balance);
 assert.throws(()=>checkTransfer(lot,'1',lot.balance),{code:'INVALID_LOCATION'});
 assert.throws(()=>checkTransfer(lot,'2','3'),{code:'WHOLE_LOT_REQUIRED'});
 assert.throws(()=>checkTransfer({...lot,reserved:'0.0001'},'2',lot.balance),{code:'STOCK_RESERVED'});
 assert.throws(()=>checkTransfer({...lot,status:'quarantine'},'2',lot.balance),{code:'LOT_NOT_RELEASED'});
});
test('Document routes require read and the specific command permission',async t=>{
 const pass=(_req,_res,next)=>next();
 const handler=(type,action)=>(_req,res)=>res.json([type,action]);
 const controller=new Proxy({toolList:handler,toolDetail:handler,toolCommand:handler,documentList:handler,documentDetail:handler,documentCommand:handler,finished:new Proxy({},{get:()=>pass})},{get:(obj,key)=>obj[key]??pass});
 const requirePermission=code=>(req,res,next)=>req.get('x-test')?.split(',').includes(code)?next():res.sendStatus(403);
 const app=express();
 app.use(createStockRouter(controller,{guard:pass,authenticate:pass,requirePermission}));
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>server.close());
 await once(server,'listening');
 for(const [type,actions] of Object.entries({units:['create','update'],'tool-loans':['issue','return'],'tool-life':['record'],calibrations:['record'],warehouses:['create','update'],stocktakes:['create','count','approve'],transfers:['create','dispatch','receive']})){
  const base='http://127.0.0.1:'+server.address().port+'/'+type;
  const read='stock.'+type+'.read';
  assert.equal((await fetch(base)).status,403);
  assert.equal((await fetch(base,{headers:{'x-test':read}})).status,200);
  for(const action of actions){
   const url=base+(['create','record'].includes(action)?'':'/1/actions/'+action);
   const post=rights=>fetch(url,{method:'POST',headers:{'x-test':rights}});
   const right='stock.'+type+'.'+action;
   for(const rights of [read,right])assert.equal((await post(rights)).status,403);
   assert.deepEqual(await (await post(read+','+right+(type==='calibrations'?',stock.instruments.read':''))).json(),[type,action]);
  }
 }
});
