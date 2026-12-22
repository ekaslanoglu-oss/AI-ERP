// CMM programları (K-119) gövde doğrulaması: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CMM_PROGRAM_STATUSES,isCmmStepName,createInput,updateInput,obsoleteInput,listQuery } from '../../src/modules/quality/cmm-programs.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};
const body={part_revision_id:'7',program_name:' PRT-500_OP1 ',program_revision:'A',software:'Calypso',location:'CMM PC \\\\Programlar\\PRT-500',programmer_staff_id:'3',notes:null};

test('CMM program: statuses and CMM step rule',()=>{
 assert.deepEqual(CMM_PROGRAM_STATUSES,['active','obsolete']);
 assert.equal(isCmmStepName('CMM ölçüm'),true);
 assert.equal(isCmmStepName('Son kontrol (cmm)'),true);
 assert.equal(isCmmStepName('Son kontrol'),false);
 assert.equal(isCmmStepName(null),false);
});

test('CMM program: create, update and obsolete bodies',()=>{
 assert.deepEqual(createInput(body),{partRevisionId:'7',programName:'PRT-500_OP1',programRevision:'A',software:'Calypso',location:'CMM PC \\\\Programlar\\PRT-500',programmerStaffId:'3',notes:null});
 assert.equal(code(()=>createInput({...body,location:' '})),'INVALID_PROGRAM_LOCATION');
 assert.equal(code(()=>createInput({...body,programmer_staff_id:null})),'INVALID_PROGRAMMER');
 assert.equal(code(()=>createInput({...body,program_revision:''})),'INVALID_PROGRAM_REVISION');
 assert.equal(code(()=>createInput({...body,file:'x.prg'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>updateInput({location:'x',programmer_staff_id:'3'})),'INVALID_VERSION');
 assert.equal(code(()=>updateInput({version:1,program_name:'x',location:'x',programmer_staff_id:'3'})),'UNKNOWN_FIELD');
 assert.equal(updateInput({version:1,location:'x',programmer_staff_id:'3',software:''}).software,null);
 assert.equal(code(()=>obsoleteInput({version:1,reason:''})),'INVALID_OBSOLETE_REASON');
 assert.equal(listQuery({}).status,'active');
 assert.equal(code(()=>listQuery({status:'x'})),'INVALID_FILTER');
 assert.equal(listQuery({part_revision_id:'4'}).partRevisionId,'4');
});
