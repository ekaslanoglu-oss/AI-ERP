import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveInsights,capacityObservation,historyCounts,comparisonScale} from '../src/features/backups/premium-model.js';
const t='2026-12-22T08:00:00Z';
test('premium archive chart includes actual retained files only, Istanbul calendar days and actual type distribution',()=>{
 const items=[{name:'manual-a',at:'2026-12-15T21:00:00Z'},{name:'daily-b',at:'2026-12-22T04:00:00Z'},{name:'weekly-c',at:'2026-12-22T04:00:00Z'},{name:'monthly-old',at:'2026-11-01T00:00:00Z'},{name:'unknown-date',at:'bad'},{name:'release-out',at:'2026-12-23T04:00:00Z'}];
 const r=archiveInsights(items,true,7,t);
 assert.equal(r.from,'2026-12-16');assert.equal(r.to,'2026-12-22');
 assert.deepEqual(r.buckets.map(x=>x.count),[1,0,0,0,0,0,2]);
 assert.equal(r.total,3);assert.equal(r.peak,2);assert.equal(r.excluded,1);assert.equal(r.kinds.find(x=>x.key==='manual').count,1);
 assert.equal(r.kinds.reduce((n,x)=>n+x.count,0),r.total);
 assert.equal(archiveInsights(items,true,30,t).buckets.length,30);
});
test('premium chart does not show stale, malformed, or missing inventory as current',()=>{
 assert.equal(archiveInsights([],false,7,t),null);
 assert.equal(archiveInsights(null,true,7,t),null);
 assert.equal(archiveInsights([],true,500,t),null);
 const r=archiveInsights([],true,7,t);assert.equal(r.total,0);assert.equal(r.buckets.length,7);assert.equal(r.peak,1);
});
test('capacity ring only uses measured valid total/free; missing totals remain unknown',()=>{
 assert.deepEqual(capacityObservation({free:750,total:1000,state:'ok'}),{occupied:250,total:1000,free:750,percent:25});
 assert.equal(capacityObservation({free:0,total:1000,state:'critical'}).percent,100);
 assert.equal(capacityObservation({free:1000,total:1000,state:'ok'}).percent,0);
 for(const input of [undefined,{free:300,state:'ok'},{free:1100,total:1000,state:'ok'},{free:-1,total:1000,state:'ok'},{free:0,total:0,state:'ok'},{free:200,total:1000,state:'unknown'}])assert.equal(capacityObservation(input),null);
});
test('history overview counts filtered records, never pretends they are distinct completed operations',()=>{
 assert.deepEqual(historyCounts([{source:'vault',event:'create.ok'},{source:'recovery',event:'backup.recovery.failed'},{source:'activation',error:'FAIL'},{source:'other'}]),{total:4,failed:2,groups:{vault:1,recovery:1,activation:1,other:1}});
 assert.equal(historyCounts(null),null);
});
test('ERP comparison scales exact decimal strings without Number rounding or fabricated values',()=>{
 assert.deepEqual(comparisonScale('10','20'),{active:50,target:100});
 assert.deepEqual(comparisonScale('0','0'),{active:0,target:0});
 assert.deepEqual(comparisonScale('100000000000000000000','200000000000000000000'),{active:50,target:100});
 assert.equal(comparisonScale(null,'12'),null);assert.equal(comparisonScale('-1','12'),null);
});
