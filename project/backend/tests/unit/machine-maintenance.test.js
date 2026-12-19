// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
// machines public index: tezgâh bakımı kuralları ve girdi doğrulama (K-106).
import { formatMaintenanceNumber,addDays,dueState,blocksMachine,DUE_SOON_DAYS,planCreateInput,planUpdateInput,orderCreateInput,orderCompleteInput,orderCancelInput,
 MACHINES_PERMISSIONS } from '../../src/modules/machines/index.js';
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';
const code=error=>error.code;

test('Maintenance number, day arithmetic and due state (7-day window)',()=>{
 assert.equal(formatMaintenanceNumber(2026,'1'),'BKM-2026-0001');
 assert.equal(formatMaintenanceNumber(2026,'12345'),'BKM-2026-12345');
 // Ay, yıl ve artık yıl geçişi.
 assert.equal(addDays('2026-12-28',5),'2027-01-02');
 assert.equal(addDays('2028-02-28',1),'2028-02-29');
 assert.equal(addDays('2026-03-01',-1),'2026-02-28');
 assert.equal(DUE_SOON_DAYS,7);
 assert.equal(dueState('2026-12-12','2026-12-13'),'overdue');
 assert.equal(dueState('2026-12-13','2026-12-13'),'due_soon');
 assert.equal(dueState('2026-12-20','2026-12-13'),'due_soon');
 assert.equal(dueState('2026-12-21','2026-12-13'),'ok');
});

test('Machine lock: open/in-progress breakdown and in-progress planned maintenance stop the machine',()=>{
 assert.equal(blocksMachine({kind:'breakdown',status:'open'}),true);
 assert.equal(blocksMachine({kind:'breakdown',status:'in_progress'}),true);
 assert.equal(blocksMachine({kind:'planned',status:'open'}),false);
 assert.equal(blocksMachine({kind:'planned',status:'in_progress'}),true);
 for(const status of ['completed','approved','cancelled']) for(const kind of ['planned','breakdown']) assert.equal(blocksMachine({kind,status}),false,kind+status);
});

test('Plan input: interval 1–3650 days, real calendar date, partial update, unknown fields rejected',()=>{
 const body={machine_id:'5',name:'  Yağ değişimi ',interval_days:30,next_due_on:'2026-12-20',instructions:''};
 assert.deepEqual(planCreateInput(body),{machineId:'5',name:'Yağ değişimi',intervalDays:30,nextDueOn:'2026-12-20',instructions:null});
 assert.throws(()=>planCreateInput({...body,interval_days:0}),e=>code(e)==='INVALID_INTERVAL_DAYS');
 assert.throws(()=>planCreateInput({...body,interval_days:3651}),e=>code(e)==='INVALID_INTERVAL_DAYS');
 assert.throws(()=>planCreateInput({...body,interval_days:'30'}),e=>code(e)==='INVALID_INTERVAL_DAYS');
 assert.throws(()=>planCreateInput({...body,next_due_on:'2026-02-30'}),e=>code(e)==='INVALID_DATE');
 assert.throws(()=>planCreateInput({...body,interval_run_minutes:100}),e=>code(e)==='UNKNOWN_FIELD');
 assert.throws(()=>planCreateInput({...body,machine_id:5}),e=>code(e)==='INVALID_MACHINE');
 assert.deepEqual(planUpdateInput({version:2,active:false}),{version:2,active:false});
 assert.deepEqual(planUpdateInput({version:0,instructions:null}),{version:0,instructions:null});
 assert.throws(()=>planUpdateInput({version:2}),e=>code(e)==='NOTHING_TO_UPDATE');
 assert.throws(()=>planUpdateInput({version:2,active:'false'}),e=>code(e)==='INVALID_ACTIVE');
});

test('Order input: breakdown needs machine and description; planned comes from a plan; completion needs work done and minutes; cancel needs a reason',()=>{
 assert.deepEqual(orderCreateInput({kind:'breakdown',machine_id:'3',description:'İş mili titriyor'}),
  {kind:'breakdown',machineId:'3',planId:null,description:'İş mili titriyor',downtimeReasonId:null});
 assert.throws(()=>orderCreateInput({kind:'breakdown',machine_id:'3'}),e=>code(e)==='INVALID_DESCRIPTION');
 assert.throws(()=>orderCreateInput({kind:'breakdown',machine_id:'3',plan_id:'1',description:'x'}),e=>code(e)==='PLAN_NOT_ALLOWED');
 assert.deepEqual(orderCreateInput({kind:'planned',plan_id:'7'}),{kind:'planned',machineId:null,planId:'7',description:null});
 // Duruş nedeni (K-117): yalnız arızada, isteğe bağlı.
 assert.equal(orderCreateInput({kind:'breakdown',machine_id:'3',description:'x',downtime_reason_id:'4'}).downtimeReasonId,'4');
 assert.throws(()=>orderCreateInput({kind:'planned',plan_id:'7',downtime_reason_id:'4'}),e=>code(e)==='INVALID_REASON_CODE');
 assert.throws(()=>orderCreateInput({kind:'breakdown',machine_id:'3',description:'x',downtime_reason_id:'abc'}),e=>code(e)==='INVALID_REASON_CODE');
 assert.throws(()=>orderCreateInput({kind:'planned',plan_id:'7',machine_id:'3'}),e=>code(e)==='MACHINE_FROM_PLAN');
 assert.throws(()=>orderCreateInput({kind:'repair',machine_id:'3',description:'x'}),e=>code(e)==='INVALID_KIND');
 assert.deepEqual(orderCompleteInput({version:1,work_done:'Rulman değişti',duration_minutes:90}),{version:1,workDone:'Rulman değişti',durationMinutes:90});
 assert.throws(()=>orderCompleteInput({version:1,work_done:'x',duration_minutes:0}),e=>code(e)==='INVALID_DURATION');
 assert.throws(()=>orderCompleteInput({version:1,work_done:'  ',duration_minutes:5}),e=>code(e)==='INVALID_WORK_DONE');
 assert.throws(()=>orderCancelInput({version:1,reason:''}),e=>code(e)==='REASON_REQUIRED');
});

test('Maintenance permissions are in the admin bootstrap list',()=>{
 const codes=ADMIN_PERMISSIONS.map(([permission])=>permission);
 for(const permission of Object.values(MACHINES_PERMISSIONS)) assert.ok(codes.includes(permission),permission);
});
