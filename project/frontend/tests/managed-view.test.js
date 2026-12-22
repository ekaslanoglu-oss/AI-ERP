import test from 'node:test';
import assert from 'node:assert/strict';
import {maintenanceView} from '../src/features/backups/managed-view.js';
const intent={id:'operation',at:1000};
const status=(phase,more={})=>({managed:true,busy:false,apiReady:true,phase,matched:true,...more});
test('Only matching completed operation with ready API is successful',()=>{
 assert.equal(maintenanceView(status('complete'),intent,2000).success,true);
 for(const v of [status('complete',{matched:false}),status('complete',{apiReady:false}),status('failed'),null,status('needs_operator')])assert.notEqual(maintenanceView(v,intent,20000).success,true);
});
test('All maintenance stages remain visible even without authentication or an intent',()=>{
 for(const phase of ['queued','draining','switching','starting'])assert.equal(maintenanceView(status(phase,{busy:true,apiReady:false}),null).show,true);
 assert.equal(maintenanceView(status('needs_operator'),null).canReturn,false);
});
test('Network loss and stale unrelated results do not authorize repeats',()=>{
 assert.equal(maintenanceView(null,intent).canReturn,false);
 assert.equal(maintenanceView(status('complete',{matched:false}),intent,2000).canReturn,false);
 assert.equal(maintenanceView(status('complete',{matched:false}),intent,20000).canReturn,true);
 assert.equal(maintenanceView(status('idle'),null).show,false);
});
