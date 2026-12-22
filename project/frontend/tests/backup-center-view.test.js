import test from 'node:test';
import assert from 'node:assert/strict';
import {centerSections,centerObservation,copyObservation,documentObservation,pitrObservation,recoveryAllowed} from '../src/features/backups/center-view.js';
const at='2026-12-22T07:15:00Z';
const good={configured:true,items:[{copyPresent:true,offsitePresent:true,bytes:100,at}],lastCheck:at,overdue:false,mirrorState:'reachable',offsiteState:'reachable',documents:true,alertConfigured:true,busy:false,capacity:{local:{free:1e10,state:'ok'},mirror:{free:1e10,state:'ok'},offsite:{free:1e10,state:'ok'}}};
const checked={at,from:'2026-12-21T14:35:00Z',to:'2026-12-22T07:14:02Z',target:'2026-12-22T07:14:00Z',drill:true};
const pitr={state:'observed',checked,candidate:{from:checked.from,to:'2026-12-22T08:00:00Z'},documentSnapshots:true,offsiteConfigured:true};
test('All 10 navigation sections have unique stable IDs and labels',()=>{
 assert.equal(centerSections.length,10);assert.equal(new Set(centerSections.map(s=>s.id)).size,10);assert.equal(new Set(centerSections.map(s=>s.label)).size,10);
});
test('Recovery requires both system administrator role and explicit permission',()=>{
 assert.equal(recoveryAllowed({roles:['system_admin'],permissions:[]}),false);
 assert.equal(recoveryAllowed({roles:['viewer'],permissions:['backups.recovery.execute']}),false);
 assert.equal(recoveryAllowed({roles:['system_admin'],permissions:['backups.recovery.execute']}),true);
});
test('Presence is not proof of backup integrity or independent physical media',()=>{
 assert.deepEqual(copyObservation(good.items,'reachable','copyPresent'),{tone:'neutral',value:'1/1 dosya mevcut',count:1});
 assert.equal(copyObservation([{}],'reachable','copyPresent').tone,'warn');
 assert.equal(copyObservation(good.items,'off','copyPresent').tone,'warn');
 assert.equal(copyObservation(good.items,'unavailable','copyPresent').tone,'bad');
});
test('Schedule success is limited to the reported check; no global guarantee',()=>{
 const o=centerObservation({data:good,pitr,pitrStale:false,allowed:true});
 assert.equal(o.tone,'neutral');assert.equal(o.issues.length,0);
 assert.deepEqual(o.checks.filter(c=>c.tone==='ok').map(c=>c.id),['schedule']);
 assert.equal(o.point.target,checked.target);
});
test('Missing offsite, alerts, disk measurements and quarantine are explicit',()=>{
 const o=centerObservation({data:{...good,offsiteState:'off',alertConfigured:false,capacity:{local:{free:null,state:'ok'}}},allowed:true,pitr,pitrStale:false,recovery:{activation:{enabled:true,quarantine:true}}});
 for(const id of ['remote','alerts','disk-local','disk-mirror','quarantine'])assert.ok(o.issues.some(c=>c.id===id),id);
 assert.equal(o.tone,'warn');
});
test('Critical disk and unavailable mirror cannot produce successful status',()=>{
 const o=centerObservation({data:{...good,mirrorState:'unavailable',capacity:{...good.capacity,local:{free:100,state:'critical'}}}});
 assert.equal(o.tone,'bad');assert.ok(o.issues.some(c=>c.id==='disk-local'&&c.tone==='bad'));
});
test('Missing or stale status never displays successful archive metrics',()=>{
 for(const o of [centerObservation({data:good,stale:true}),centerObservation({data:null}),centerObservation({data:{...good,configured:false}})]){
  assert.equal(o.current,false);assert.equal(o.tone,'warn');assert.equal(o.checks.length,0);
 }
});
test('PITR only reports a real proven target; whole candidate range is not proven',()=>{
 const o=pitrObservation(pitr,false,true);
 assert.equal(o.target,checked.target);assert.equal(o.range.to,pitr.candidate.to);assert.equal(o.tone,'neutral');
 for(const c of [{...checked,drill:false},{...checked,target:'invalid'},{...checked,target:pitr.candidate.to},{...checked,from:null}])assert.equal(pitrObservation({...pitr,checked:c},false,true).target,null);
 assert.equal(pitrObservation(pitr,true,true).target,null);
 assert.equal(pitrObservation(pitr,false,false).target,null);
});
test('Document folder and version configuration are independent and unknown is not on',()=>{
 assert.deepEqual(documentObservation(good,false,{documentSnapshots:false},false,true),{logical:'configured',versions:'off'});
 assert.deepEqual(documentObservation(good,true,pitr,true,true),{logical:null,versions:null});
 assert.equal(documentObservation(good,false,pitr,false,false).versions,null);
});
test('Logical offsite does not imply physical PITR offsite protection',()=>{
 const o=centerObservation({data:good,pitr:{...pitr,offsiteConfigured:false,lastProtection:{ok:false}},pitrStale:false,allowed:true});
 assert.ok(o.issues.some(c=>c.id==='pitr-remote'));assert.ok(o.issues.some(c=>c.id==='pitr-protection'&&c.tone==='bad'));
});
