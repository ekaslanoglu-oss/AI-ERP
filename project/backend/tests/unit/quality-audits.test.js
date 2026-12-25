// Denetimler (K-118) gövde doğrulaması: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIT_TYPES,AUDIT_STATUSES,FINDING_KINDS,CAPA_REQUIRED_KINDS,formatAuditNumber,createInput,updateInput,performInput,findingInput,findingUpdateInput,
 findingCloseInput,fileAddInput,fileRemoveInput,closeInput,cancelInput,listQuery,independenceWarning } from '../../src/modules/quality/audits.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};
const plan={audit_type:'internal',department:'production',scope:'Talaşlı imalat prosesi',clauses:'8.5.1, 8.5.2',planned_on:'2027-01-15',auditor_staff_id:'4'};

test('Audit number, types, statuses and finding kinds',()=>{
 assert.equal(formatAuditNumber(2026,3),'DNT-2026-0003');
 assert.deepEqual(AUDIT_TYPES,['internal','customer','certification']);
 assert.deepEqual(AUDIT_STATUSES,['planned','performed','closed','cancelled']);
 assert.deepEqual(FINDING_KINDS,['major','minor','observation','improvement']);
 assert.deepEqual(CAPA_REQUIRED_KINDS,['major','minor']);
});

test('Audit plan: auditor is staff or a typed name, external audit needs organization, dates checked',()=>{
 assert.deepEqual(createInput(plan),{auditType:'internal',organization:null,department:'production',scope:'Talaşlı imalat prosesi',clauses:'8.5.1, 8.5.2',
  plannedOn:'2027-01-15',auditorStaffId:'4',auditorName:null});
 assert.equal(createInput({...plan,auditor_staff_id:null,auditor_name:' Dış Denetçi '}).auditorName,'Dış Denetçi');
 assert.equal(code(()=>createInput({...plan,auditor_name:'Ayşe'})),'AUDITOR_REQUIRED');
 assert.equal(code(()=>createInput({...plan,auditor_staff_id:null})),'AUDITOR_REQUIRED');
 assert.equal(code(()=>createInput({...plan,audit_type:'customer'})),'ORGANIZATION_REQUIRED');
 assert.equal(createInput({...plan,audit_type:'certification',organization:'TÜV',department:null}).organization,'TÜV');
 assert.equal(code(()=>createInput({...plan,audit_type:'supplier'})),'INVALID_AUDIT_TYPE');
 assert.equal(code(()=>createInput({...plan,department:'it'})),'INVALID_DEPARTMENT');
 assert.equal(code(()=>createInput({...plan,planned_on:'2027-02-30'})),'INVALID_PLANNED_ON');
 assert.equal(code(()=>createInput({...plan,scope:' '})),'INVALID_SCOPE');
 assert.equal(code(()=>createInput({...plan,status:'closed'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>updateInput(plan)),'INVALID_VERSION');
 assert.equal(updateInput({...plan,version:3}).version,3);
});

test('Audit perform, findings, close and cancel bodies',()=>{
 assert.deepEqual(performInput({version:1,performed_on:'2026-12-18',summary:'  '}),{version:1,performedOn:'2026-12-18',summary:null});
 assert.equal(code(()=>performInput({version:1})),'INVALID_PERFORMED_ON');
 assert.deepEqual(findingInput({version:2,kind:'minor',clause:'7.1.5',description:'Mikrometre etiketi yok'}),{version:2,kind:'minor',clause:'7.1.5',description:'Mikrometre etiketi yok'});
 assert.equal(code(()=>findingInput({version:2,kind:'critical',description:'x'})),'INVALID_FINDING_KIND');
 assert.equal(code(()=>findingInput({version:2,kind:'minor',description:''})),'INVALID_FINDING_DESCRIPTION');
 assert.equal(findingUpdateInput({version:2,finding_id:'9',kind:'observation',description:'x'}).findingId,'9');
 assert.equal(code(()=>findingUpdateInput({version:2,kind:'observation',description:'x'})),'INVALID_FINDING');
 assert.equal(code(()=>findingCloseInput({version:2,finding_id:'9'})),'INVALID_CLOSE_NOTE');
 assert.equal(closeInput({version:4}).note,null);
 assert.equal(code(()=>cancelInput({version:0,reason:''})),'INVALID_CANCEL_REASON');
});

test('Audit list filter and independence warning',()=>{
 assert.equal(listQuery({}).status,'active');
 assert.equal(listQuery({status:'attention'}).status,'attention');
 assert.equal(code(()=>fileAddInput({version:0,description:'x'})),'DOCUMENT_FILE_REQUIRED');
 assert.equal(code(()=>fileAddInput({version:0,location:'y'.repeat(301)})),'INVALID_DOCUMENT_LOCATION');
 assert.deepEqual(fileAddInput({version:1,location:' Arşiv '}),{version:1,fileId:null,location:'Arşiv',description:null});
 assert.equal(code(()=>fileRemoveInput({version:1})),'INVALID_FILE');
 assert.equal(listQuery({status:'all',type:'customer'}).type,'customer');
 assert.equal(code(()=>listQuery({status:'open'})),'INVALID_FILTER');
 assert.equal(code(()=>listQuery({type:'x'})),'INVALID_FILTER');
 assert.equal(independenceWarning('internal','quality','quality'),true);
 assert.equal(independenceWarning('internal','quality','production'),false);
 assert.equal(independenceWarning('internal',null,'quality'),false);
 assert.equal(independenceWarning('customer','quality','quality'),false);
});
