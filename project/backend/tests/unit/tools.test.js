import test from 'node:test';
import assert from 'node:assert/strict';
import {unitInput,validateIssue} from '../../src/modules/stock/tools.js';
import {createMachineBoard,WEEK_SQL} from '../../src/modules/production/machine-board.js';
test('Units normalize codes and reject unsupported changes',()=>{
 const input={code:'MM',name:'Milimetre',dimension:'Uzunluk'};
 assert.equal(unitInput(input,false).code,'mm');
 assert.throws(()=>unitInput(input,true),{code:'UNKNOWN_FIELD'});
 assert.throws(()=>unitInput({...input,code:'x y'},false),{code:'INVALID_CODE'});
});
test('Tool issues respect lot quality, kind and exact available balance',()=>{
 const lot={item_kind:'cutting_tool',status:'released',balance:'4.0001',reserved:'3'};
 validateIssue(lot,'1.0001');
 assert.throws(()=>validateIssue(lot,'1.0002'),{code:'STOCK_NOT_AVAILABLE'});
 assert.throws(()=>validateIssue({...lot,status:'quarantine'},'1'),{code:'LOT_NOT_RELEASED'});
 assert.throws(()=>validateIssue({...lot,item_kind:'raw_material'},'1'),{code:'INVALID_TOOL'});
});
test('Weekly results are served in the existing machine board transaction',async()=>{
 const t={},weekly=[{day:'2026-12-14',produced:'15',due:'20'}];
 const db={transaction:f=>f(t),query:(sql,options)=>{assert.equal(options.transaction,t);return sql===WEEK_SQL?weekly:[];}};
 const inputs={
  read:async tx=>{
   assert.equal(tx,t);
   return {
    calendar:{
     shifts:[1,2,3,4,5].map(weekday=>({
      weekday,start:'08:00',end:'16:00'
     })),
     exceptions:[]
    },
    maintenance:{active:[],plans:[]},
    calendarVersion:1
   };
  }
 };
 const board=await createMachineBoard(db,{
  // Tezgâh duruşu (K-123): açık duruş yok.
  inputs,downtime:{openByMachine:async()=>new Map()},clock:()=>new Date('2026-12-17T06:00:00Z')
 }).board();
 assert.deepEqual(board.weekly,weekly);
 assert.equal(board.calendar_version,1);
 assert.ok(board.calendar.days.length>0);
});
