// Yönetim gözden geçirmesi (YGG, K-123) gövde doğrulaması: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REVIEW_STATUSES,ACTION_KINDS,COMMENT_KEYS,MAX_PARTICIPANTS,formatReviewNumber,participantIds,createInput,updateInput,commentsInput,holdInput,
 actionInput,actionUpdateInput,actionCompleteInput,closeInput,cancelInput,listQuery,actionsQuery,onTimeRate } from '../../src/modules/quality/management-reviews.js';
import { createInput as capaInput } from '../../src/modules/quality/corrective-actions.js';
const code=work=>{try{work();}catch(error){return error.message;}return null;};
const plan={period_from:'2026-01-01',period_to:'2026-12-31',planned_on:'2027-01-20',agenda:' Yıllık YGG ',participant_staff_ids:['3','7']};

test('Review number, statuses, action kinds and comment headings',()=>{
 assert.equal(formatReviewNumber(2026,4),'YGG-2026-0004');
 assert.deepEqual(REVIEW_STATUSES,['planned','held','closed','cancelled']);
 assert.deepEqual(ACTION_KINDS,['improvement','change','resource','other']);
 assert.equal(COMMENT_KEYS.length,13);
 assert.ok(COMMENT_KEYS.includes('previous_actions')&&COMMENT_KEYS.includes('delivery')&&COMMENT_KEYS.includes('resources'));
});

test('Review plan: period at most 3 years, valid dates, 1-50 distinct participants',()=>{
 assert.deepEqual(createInput(plan),{periodFrom:'2026-01-01',periodTo:'2026-12-31',plannedOn:'2027-01-20',agenda:'Yıllık YGG',participants:['3','7']});
 assert.equal(createInput({...plan,agenda:'  '}).agenda,null);
 assert.equal(code(()=>createInput({...plan,period_to:'2025-12-31'})),'INVALID_PERIOD');
 assert.equal(code(()=>createInput({...plan,period_from:'2026-02-30'})),'INVALID_PERIOD');
 assert.equal(code(()=>createInput({...plan,period_from:'2023-01-01',period_to:'2025-12-31'})),null);
 assert.equal(code(()=>createInput({...plan,period_from:'2023-01-01',period_to:'2026-01-01'})),'PERIOD_TOO_LONG');
 assert.equal(code(()=>createInput({...plan,planned_on:'yarın'})),'INVALID_PLANNED_ON');
 assert.equal(code(()=>createInput({...plan,participant_staff_ids:[]})),'PARTICIPANTS_REQUIRED');
 assert.equal(code(()=>createInput({...plan,participant_staff_ids:'3'})),'PARTICIPANTS_REQUIRED');
 assert.equal(code(()=>createInput({...plan,participant_staff_ids:['3','3']})),'DUPLICATE_PARTICIPANT');
 assert.equal(code(()=>createInput({...plan,participant_staff_ids:[3]})),'INVALID_PARTICIPANT');
 assert.equal(code(()=>participantIds(Array.from({length:MAX_PARTICIPANTS+1},(_,i)=>String(i+1)))),'TOO_MANY_PARTICIPANTS');
 assert.equal(code(()=>createInput({...plan,status:'held'})),'UNKNOWN_FIELD');
 assert.equal(updateInput({...plan,version:2}).version,2);
 assert.equal(code(()=>updateInput(plan)),'INVALID_VERSION');
});

test('Comments: known headings only, empty ones dropped, length limit',()=>{
 assert.deepEqual(commentsInput({version:1,comments:{delivery:' Teslim oranı düştü. ',risks:'',audits:null}}),{version:1,comments:{delivery:'Teslim oranı düştü.'}});
 assert.equal(code(()=>commentsInput({version:1,comments:{weather:'x'}})),'INVALID_COMMENTS');
 assert.equal(code(()=>commentsInput({version:1,comments:['x']})),'INVALID_COMMENTS');
 assert.equal(code(()=>commentsInput({version:1,comments:{delivery:'x'.repeat(4001)}})),'INVALID_COMMENTS');
 assert.equal(commentsInput({version:1,comments:{delivery:'satır 1\nsatır 2'}}).comments.delivery,'satır 1\nsatır 2');
});

test('Held, actions, close and cancel bodies',()=>{
 assert.deepEqual(holdInput({version:0,held_on:'2027-01-20',summary:''}),{version:0,heldOn:'2027-01-20',summary:null,participants:null});
 assert.deepEqual(holdInput({version:0,held_on:'2027-01-20',participant_staff_ids:['5']}).participants,['5']);
 assert.equal(code(()=>holdInput({version:0})),'INVALID_HELD_ON');
 const action={version:3,kind:'resource',description:'Yeni CMM alınsın',owner_staff_id:'9',due_date:'2027-03-31'};
 assert.deepEqual(actionInput(action),{version:3,kind:'resource',description:'Yeni CMM alınsın',ownerStaffId:'9',dueDate:'2027-03-31'});
 assert.equal(code(()=>actionInput({...action,kind:'wish'})),'INVALID_ACTION_KIND');
 assert.equal(code(()=>actionInput({...action,owner_staff_id:null})),'INVALID_ACTION_OWNER');
 assert.equal(code(()=>actionInput({...action,due_date:null})),'INVALID_DUE_DATE');
 assert.equal(code(()=>actionInput({...action,description:' '})),'INVALID_ACTION_DESCRIPTION');
 assert.equal(actionUpdateInput({...action,action_id:'12'}).actionId,'12');
 assert.equal(code(()=>actionUpdateInput(action)),'INVALID_ACTION');
 assert.equal(actionCompleteInput({version:1,action_id:'2',note:' Eğitim verildi '}).note,'Eğitim verildi');
 assert.equal(code(()=>actionCompleteInput({version:1,action_id:'2',note:''})),'INVALID_DONE_NOTE');
 assert.equal(closeInput({version:1}).note,null);
 assert.equal(code(()=>cancelInput({version:1,reason:''})),'INVALID_CANCEL_REASON');
});

test('List filters and on-time rate',()=>{
 assert.equal(listQuery({}).status,'active');
 assert.equal(code(()=>listQuery({status:'open'})),'INVALID_FILTER');
 assert.equal(actionsQuery({}).status,'open');
 assert.equal(actionsQuery({status:'overdue'}).status,'overdue');
 assert.equal(code(()=>actionsQuery({status:'late'})),'INVALID_FILTER');
 assert.equal(onTimeRate(0,0),null);
 assert.equal(onTimeRate(9,1),'90.0');
 assert.equal(onTimeRate(2,1),'66.7');
});

test('DÖF source: exactly one of report, finding or YGG decision',()=>{
 const base={title:'Kaynak yetersizliği',owner_user_id:'1',due_date:null};
 assert.equal(capaInput({...base,management_review_action_id:'5'}).reviewActionId,'5');
 assert.equal(capaInput({...base,nonconformance_id:'5'}).reviewActionId,null);
 assert.equal(code(()=>capaInput({...base,management_review_action_id:'5',audit_finding_id:'2'})),'INVALID_SOURCE');
 assert.equal(code(()=>capaInput(base)),'INVALID_SOURCE');
 assert.equal(code(()=>capaInput({...base,management_review_action_id:'x'})),'INVALID_ACTION');
});
