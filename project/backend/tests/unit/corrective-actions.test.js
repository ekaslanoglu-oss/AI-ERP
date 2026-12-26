// DÖF (CAPA, K-094) gövde doğrulaması ve yöntem tanımı: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPA_METHODS,formatCapaNumber,createInput,assignInput,stepInput,evidenceInput,reviewInput,closeInput,cancelInput,listQuery } from '../../src/modules/quality/corrective-actions.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};

test('CAPA: 8D method has D1–D8, review gate before D8 and reopen from D4',()=>{
 const method=CAPA_METHODS['8d'];
 assert.deepEqual(method.steps.map(s=>s.code),['D1','D2','D3','D4','D5','D6','D7','D8']);
 assert.deepEqual(method.steps.filter(s=>!s.beforeReview).map(s=>s.code),['D8']);
 assert.ok(method.steps.some(s=>s.code===method.reopenFrom));
 assert.equal(formatCapaNumber(2026,7),'DÖF-2026-0007');
});

test('CAPA: create and assign bodies',()=>{
 assert.deepEqual(createInput({nonconformance_id:'12',title:' Çapak kaçağı ',owner_user_id:'3',due_date:'2026-12-31'}),
  {nonconformanceId:'12',auditFindingId:null,reviewActionId:null,riskActionId:null,objectiveMissId:null,complaintId:null,title:'Çapak kaçağı',ownerUserId:'3',dueDate:'2026-12-31',method:'8d'});
 // Denetim bulgusu kaynağı (K-118): kaynak tam biri.
 assert.deepEqual(createInput({audit_finding_id:'5',title:'Kalibrasyon kaydı eksik',owner_user_id:'3'}),
  {nonconformanceId:null,auditFindingId:'5',reviewActionId:null,riskActionId:null,objectiveMissId:null,complaintId:null,title:'Kalibrasyon kaydı eksik',ownerUserId:'3',dueDate:null,method:'8d'});
 assert.equal(code(()=>createInput({title:'x',owner_user_id:'3'})),'INVALID_SOURCE');
 assert.equal(code(()=>createInput({nonconformance_id:'12',audit_finding_id:'5',title:'x',owner_user_id:'3'})),'INVALID_SOURCE');
 assert.equal(code(()=>createInput({audit_finding_id:'x',title:'x',owner_user_id:'3'})),'INVALID_FINDING');
 assert.equal(createInput({nonconformance_id:'12',title:'x',owner_user_id:'3',due_date:null}).dueDate,null);
 assert.equal(code(()=>createInput({nonconformance_id:'12',title:'x',owner_user_id:'3',method:'a3'})),'INVALID_METHOD');
 assert.equal(code(()=>createInput({nonconformance_id:'12',title:'x',owner_user_id:'3',method:'__proto__'})),'INVALID_METHOD');
 assert.equal(code(()=>createInput({nonconformance_id:12,title:'x',owner_user_id:'3'})),'INVALID_NONCONFORMANCE');
 assert.equal(code(()=>createInput({nonconformance_id:'12',title:'',owner_user_id:'3'})),'INVALID_TITLE');
 assert.equal(code(()=>createInput({nonconformance_id:'12',title:'x',owner_user_id:'3',due_date:'2026-02-30'})),'INVALID_DUE_DATE');
 assert.equal(code(()=>createInput({nonconformance_id:'12',title:'x',owner_user_id:'3',status:'closed'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>assignInput({title:'x',owner_user_id:'3',due_date:null})),'INVALID_VERSION');
 assert.deepEqual(assignInput({version:2,title:'x',owner_user_id:'3',due_date:null}),{version:2,title:'x',ownerUserId:'3',dueDate:null});
});

test('CAPA: step, evidence, review, close and cancel bodies',()=>{
 assert.deepEqual(stepInput({version:0,code:'D4',content:'Kök neden:\nTakım aşınması',completed:true}),{version:0,code:'D4',content:'Kök neden:\nTakım aşınması',completed:true});
 assert.deepEqual(stepInput({version:0,code:'D4',content:'  ',completed:false}),{version:0,code:'D4',content:null,completed:false});
 assert.equal(code(()=>stepInput({version:0,code:'D4',content:null,completed:true})),'STEP_CONTENT_REQUIRED');
 assert.equal(code(()=>stepInput({version:0,code:'D4;--',content:'x',completed:false})),'INVALID_STEP');
 assert.equal(code(()=>stepInput({version:0,code:'D4',content:'x'.repeat(4001),completed:false})),'INVALID_STEP_CONTENT');
 assert.equal(code(()=>stepInput({version:0,code:'D4',content:'x',completed:'yes'})),'INVALID_STEP');
 assert.deepEqual(evidenceInput({step_code:'D6',note:'Talimat güncellendi',reference:'TL-12 rev 3'}),{stepCode:'D6',note:'Talimat güncellendi',reference:'TL-12 rev 3'});
 assert.equal(evidenceInput({note:'Genel kanıt'}).stepCode,null);
 assert.equal(code(()=>evidenceInput({note:''})),'INVALID_EVIDENCE');
 assert.equal(code(()=>evidenceInput({note:'x',file:'a.pdf'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>reviewInput({version:1,result:'maybe',note:'x'})),'INVALID_EFFECTIVENESS');
 assert.equal(code(()=>reviewInput({version:1,result:'effective',note:''})),'INVALID_EFFECTIVENESS_NOTE');
 assert.deepEqual(closeInput({version:3,note:null}),{version:3,note:null});
 assert.equal(code(()=>cancelInput({version:3,reason:' '})),'INVALID_CANCEL_REASON');
});

test('CAPA: list filters',()=>{
 assert.deepEqual(listQuery({}),{q:null,status:'open',mine:false,limit:50,offset:0});
 assert.equal(listQuery({owner:'me',status:'all'}).mine,true);
 assert.equal(code(()=>listQuery({status:'x'})),'INVALID_FILTER');
 assert.equal(code(()=>listQuery({owner:'5'})),'INVALID_FILTER');
 assert.equal(code(()=>listQuery({sort:'id'})),'INVALID_FILTER');
});
