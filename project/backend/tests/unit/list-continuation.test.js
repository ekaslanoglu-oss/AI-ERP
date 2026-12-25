import test from 'node:test';
import assert from 'node:assert/strict';
import {createShipments} from '../../src/modules/sales/shipments.js';
import {createDispatches} from '../../src/modules/external/dispatches.js';
import {createPurchaseOrders} from '../../src/modules/purchasing/purchase-orders.js';
import {createShopFloorService} from '../../src/modules/production/shop-floor.service.js';

const rows=n=>Array.from({length:n},(_,i)=>({id:String(i+1),quantity:'5',received_quantity:'0'}));
const transaction=fn=>fn({});
const database=n=>({transaction,query:async(sql,{replacements:r})=>{
 if(sql.includes('GROUP BY work_order_id')||sql.includes('GROUP BY s.work_order_id'))return [];
 assert.match(sql,/OFFSET :offset/);
 return rows(n).slice(r.offset,r.offset+Number(sql.match(/LIMIT (\d+) OFFSET/)[1]));
}});
test('Sevk edilebilir tek iş 301. adayda',async()=>{
 const production={shippableTotals:async()=>new Map([['301',10000n]])};
 const svc=createShipments(database(301),{production});
 const first=await svc.ready();
 assert.deepEqual(first,{items:[],next_offset:300});
 const last=await svc.ready({offset:'300'});
 assert.equal(last.items[0].id,'301');
 assert.equal(last.next_offset,null);
 await assert.rejects(svc.ready({offset:'-1'}));
});
test('Mal kabul 201. kalemi fiyat olmadan getirir',async()=>{
 const svc=createPurchaseOrders(database(201),{});
 assert.equal((await svc.receivableLines({})).next_offset,200);
 const last=await svc.receivableLines({offset:'200'});
 assert.equal(last.items[0].id,'201');
 assert.equal('unit_price' in last.items[0],false);
 assert.equal(last.next_offset,null);
});
test('Dış proses adımları sayfa başına bir toplu okumayla hesaplanır',async()=>{
 let reads=0;
 const repo={transaction,finishedTotals:async()=>[],operationStates:async ids=>{
  reads++;
  return ids.map(id=>({id,work_order_id:id,execution:'external_process',step_no:1,good_entries:'0',nc_entries:'0',type_code:'coat',status:'planned',external_sent:'0',external_accepted:'0',external_rejected:'0',external_open:'0'}));
 }};
 const production=createShopFloorService(repo,{nonconformances:{forOperations:async()=>[]}});
 const svc=createDispatches(database(201),{production,purchaseOrders:{openLinesForOperation:async()=>[]}});
 const first=await svc.ready();
 assert.equal(first.items.length,200);
 assert.equal(reads,1);
 assert.equal(first.next_offset,200);
 const last=await svc.ready({offset:'200'});
 assert.equal(last.items[0].operation.id,'201');
 assert.equal(last.items[0].operation.remaining,'5');
 assert.equal(last.next_offset,null);
});
test('Atölye panosu ve iki kalite kuyruğu bağımsız devam eder',async()=>{
 const repo={transaction,finishedTotals:async()=>[],board:async({offset})=>rows(101).slice(offset),operationStates:async()=>[],
  pendingEntries:async(t,offset)=>rows(201).slice(offset),pendingSetups:async(t,offset)=>rows(2).slice(offset)};
 const svc=createShopFloorService(repo,{nonconformances:{forOperations:async()=>[],openList:async()=>[]}});
 assert.equal((await svc.board({})).next_offset,100);
 assert.equal((await svc.board({offset:'100'})).items[0].id,'101');
 const first=await svc.inbox();
 assert.equal(first.entries.length,200);
 assert.equal(first.setups.length,2);
 assert.equal(first.next_offset,200);
 assert.equal((await svc.inbox({offset:'200'})).entries[0].id,'201');
});
