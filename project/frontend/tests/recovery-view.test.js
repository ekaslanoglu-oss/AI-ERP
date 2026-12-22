import test from 'node:test';
import assert from 'node:assert/strict';
import {jobRunning,recoveryStep,validRecoveryVerification,jobMatches,historyRows} from '../src/features/backups/recovery-view.js';
test('verification must match archive and valid document count',()=>{
 assert.equal(validRecoveryVerification({name:'a',documents:0},'a'),true);
 for(const r of [null,{name:'b',documents:0},{name:'a',documents:-1},{name:'a',documents:'2'},{name:'a'}]) assert.equal(validRecoveryVerification(r,'a'),false);
});
test('jobs without authoritative restored status and result cannot advance',()=>{
 for(const j of [undefined,{status:'running'},{status:'failed'},{status:'restored'}]) assert.equal(recoveryStep(j,4,true),2);
 assert.equal(recoveryStep({status:'restored',result:{}},4,false),2);
 assert.equal(recoveryStep({status:'restored',result:{}},2,true),3);
 assert.equal(recoveryStep({status:'restored',result:{}},4,true),4);
});
test('pending restore identity includes source, archive name, and job id',()=>{
 const p={id:'1',name:'a',source:'server'};
 assert.equal(jobMatches({...p,status:'running'},p),true);
 assert.equal(jobMatches({...p,source:'upload'},p),false);
 assert.equal(jobMatches({...p,id:'2'},p),false);
 assert.equal(jobMatches({...p,name:'b'},p),false);
});
test('recovery and preparation are both running states; filters preserve workspace failures',()=>{
 const jobs=[{id:'1',name:'daily-a',status:'running'},{id:'2',name:'manual-b',status:'restored',preparation:{status:'preparing'}},{id:'3',name:'manual-c',status:'restored',preparation:{status:'failed'}},{id:'4',name:'weekly-a',status:'restored',workspace:{running:true}}];
 assert.equal(jobs.filter(jobRunning).length,2);
 assert.deepEqual(historyRows(jobs,'failed','').map(j=>j.id),['3']);
 assert.deepEqual(historyRows(jobs,'workspace','').map(j=>j.id),['4']);
 assert.deepEqual(historyRows(jobs,'all','MANUAL').map(j=>j.id),['2','3']);
});
