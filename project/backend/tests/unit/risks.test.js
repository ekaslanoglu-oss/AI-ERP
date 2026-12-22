// Risk ve fırsat kaydı (K-124) gövde doğrulaması ve puan kuralları: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RISK_KINDS,RISK_CATEGORIES,REVIEW_MONTHS,riskLevel,effectiveScore,formatRiskNumber,createInput,updateInput,reviewInput,actionInput,actionUpdateInput,
 actionCompleteInput,closeInput,listQuery } from '../../src/modules/quality/risks.js';
import { createInput as capaInput } from '../../src/modules/quality/corrective-actions.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};
const risk={kind:'risk',category:'equipment',title:' Tek CMM bozulursa ölçüm durur ',description:'',owner_staff_id:'4',likelihood:4,impact:5};

test('Risk number, kinds, categories, levels and review intervals',()=>{
 assert.equal(formatRiskNumber(2026,7),'RSK-2026-0007');
 assert.deepEqual(RISK_KINDS,['risk','opportunity']);
 assert.deepEqual(RISK_CATEGORIES,['supplier','equipment','personnel','customer','quality','safety','finance','other']);
 assert.deepEqual([riskLevel(25),riskLevel(15),riskLevel(14),riskLevel(8),riskLevel(7),riskLevel(1)],['high','high','medium','medium','low','low']);
 assert.deepEqual(REVIEW_MONTHS,{high:3,medium:6,low:12});
 assert.equal(effectiveScore({likelihood:4,impact:5}),20);
 assert.equal(effectiveScore({likelihood:4,impact:5,residualLikelihood:2,residualImpact:4}),8);
});

test('Risk input: scores 1-5, residual both or none, kind and category from the list',()=>{
 assert.deepEqual(createInput(risk),{kind:'risk',category:'equipment',title:'Tek CMM bozulursa ölçüm durur',description:null,ownerStaffId:'4',
  likelihood:4,impact:5,residualLikelihood:null,residualImpact:null});
 assert.deepEqual([createInput({...risk,residual_likelihood:2,residual_impact:4}).residualLikelihood,createInput({...risk,residual_likelihood:2,residual_impact:4}).residualImpact],[2,4]);
 assert.equal(code(()=>createInput({...risk,residual_likelihood:2})),'RESIDUAL_INCOMPLETE');
 for(const value of [0,6,2.5,'3',null]) assert.equal(code(()=>createInput({...risk,likelihood:value})),'INVALID_SCORE');
 assert.equal(code(()=>createInput({...risk,kind:'threat'})),'INVALID_RISK_KIND');
 assert.equal(code(()=>createInput({...risk,category:'weather'})),'INVALID_RISK_CATEGORY');
 assert.equal(code(()=>createInput({...risk,title:' '})),'INVALID_RISK_TITLE');
 assert.equal(code(()=>createInput({...risk,owner_staff_id:null})),'INVALID_RISK_OWNER');
 assert.equal(code(()=>createInput({...risk,status:'closed'})),'UNKNOWN_FIELD');
 // Bilgi düzeltmede puan gönderilmez (puan gözden geçirmeyle değişir).
 const {likelihood,impact,...info}=risk;
 assert.equal(updateInput({...info,version:2}).version,2);
 assert.equal(code(()=>updateInput({...risk,version:2})),'UNKNOWN_FIELD');
});

test('Review, action and close bodies; list filters',()=>{
 assert.deepEqual(reviewInput({version:1,reviewed_on:'2026-12-20',likelihood:4,impact:5,residual_likelihood:2,residual_impact:4,note:' Yedek CMM anlaşması yapıldı '}),
  {version:1,reviewedOn:'2026-12-20',likelihood:4,impact:5,residualLikelihood:2,residualImpact:4,note:'Yedek CMM anlaşması yapıldı'});
 assert.equal(code(()=>reviewInput({version:1,reviewed_on:'2026-12-20',likelihood:4,impact:5,note:''})),'INVALID_REVIEW_NOTE');
 assert.equal(code(()=>reviewInput({version:1,reviewed_on:'dün',likelihood:4,impact:5,note:'x'})),'INVALID_REVIEWED_ON');
 const action={version:0,description:'Yedek CMM için anlaşma',owner_staff_id:'4',due_date:'2027-03-31'};
 assert.deepEqual(actionInput(action),{version:0,description:'Yedek CMM için anlaşma',ownerStaffId:'4',dueDate:'2027-03-31'});
 assert.equal(code(()=>actionInput({...action,due_date:''})),'INVALID_DUE_DATE');
 assert.equal(actionUpdateInput({...action,action_id:'3'}).actionId,'3');
 assert.equal(code(()=>actionCompleteInput({version:0,action_id:'3',note:' '})),'INVALID_DONE_NOTE');
 assert.equal(code(()=>closeInput({version:0,reason:''})),'INVALID_CLOSE_REASON');
 assert.deepEqual(listQuery({}),{q:null,status:'active',level:null,category:null,kind:null,attention:null,limit:50,offset:0});
 assert.equal(listQuery({level:'high',attention:'review_overdue'}).attention,'review_overdue');
 for(const q of [{status:'open'},{level:'red'},{category:'x'},{attention:'late'}]) assert.equal(code(()=>listQuery(q)),'INVALID_FILTER');
});

test('DÖF source: risk action is a fourth, exclusive source',()=>{
 const base={title:'Yedek CMM',owner_user_id:'1',due_date:null};
 assert.equal(capaInput({...base,risk_action_id:'8'}).riskActionId,'8');
 assert.equal(code(()=>capaInput({...base,risk_action_id:'8',management_review_action_id:'2'})),'INVALID_SOURCE');
});
