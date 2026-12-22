import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceIdentity,verifiedSource,transitionEligible,jobLabel,jobTone,fromTurkishDay,toTurkishDay,timelineModel} from '../src/features/backups/journey-view.js';
const item={name:'manual-00000000-0000-4000-8000-000000000001.erp',at:'2026-12-22T07:00:00.000Z',bytes:123};
test('Verification cannot be reused for a changed backup or source',()=>{
 const id=sourceIdentity('server',item);
 assert.ok(id);assert.equal(verifiedSource({identity:id},sourceIdentity('server',item)),true);
 assert.equal(verifiedSource({identity:id},sourceIdentity('server',{...item,bytes:124})),false);
 assert.equal(verifiedSource({identity:id},sourceIdentity('server',null)),false);
 const staged={name:item.name,id:'some-job',status:'uploaded'};
 assert.equal(verifiedSource({identity:id},sourceIdentity('upload',null,staged)),false);
 assert.equal(sourceIdentity('upload',null,{...staged,status:'restored'}),null);
});
test('Transition options reject missing, active, stale and incompatible state',()=>{
 const job={status:'restored',result:{unknownMigrations:0}},state={enabled:true,phase:'ready'};
 assert.ok(transitionEligible(job,state,false));
 for(const j of [null,{status:'running'},{...job,result:{}},{...job,result:{unknownMigrations:1}},{...job,workspace:{running:true}},{...job,preparation:{status:'preparing'}}])assert.equal(transitionEligible(j,state,false),false);
 for(const s of [null,{enabled:false},{enabled:true,phase:'switching'}])assert.equal(transitionEligible(job,s,false),false);
 assert.equal(transitionEligible(job,state,true),false);
});
test('Failed preparation is not advertised as a successful workspace',()=>{
 const j={status:'restored',result:{},preparation:{status:'failed'}};
 assert.equal(jobTone(j),'bad');assert.match(jobLabel(j),/hazırlanamadı/);
 assert.equal(jobTone({status:'running'}),'neutral');
});
test('Turkish dates are explicit and invalid input remains invalid',()=>{
 assert.equal(fromTurkishDay('22.12.2026'),'2026-12-22');
 assert.equal(toTurkishDay('2026-12-22'),'22.12.2026');
 assert.equal(fromTurkishDay('31.02.2026'),'31.02.2026');
});
test('Timeline positions only real tested target and strictly interior selections',()=>{
 const from='2026-12-22T07:00:00.000Z',to='2026-12-22T08:00:00.000Z',target='2026-12-22T07:30:00.000Z';
 const checked={drill:true,at:to,from,to,target};
 assert.equal(timelineModel({from,to},checked,target).proofPosition,50);
 assert.equal(timelineModel({from,to},checked,from).targetPosition,null);
 assert.equal(timelineModel({from,to},{...checked,drill:false},target).proofPosition,null);
 assert.equal(timelineModel({from,to},{...checked,target:from},target).proofPosition,null);
 assert.equal(timelineModel({from:to,to:from},checked,target),null);
});
