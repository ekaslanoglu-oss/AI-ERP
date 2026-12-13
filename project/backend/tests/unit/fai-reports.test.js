// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
// quality public index: FAI raporu kuralları ve form doğrulama (K-107, AS9102).
import { formatFaiNumber,FORM1_FIELDS,form1Input,form2Input,form3Input,faiCreateInput,faiUpdateInput,submitProblems,mergeForm3,QUALITY_PERMISSIONS } from '../../src/modules/quality/index.js';
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';
const code=error=>error.code;
const row=(no,extra={})=>({balloon_no:no,requirement:'Ø'+no,kind:'variable',nominal:'25',lower_limit:'24.95',upper_limit:'25.05',unit:'mm',actual:null,result:null,
 instrument:null,nonconformance_no:null,source:'system',...extra});

test('FAI number and create input: reason note required for "other" and partial FAI',()=>{
 assert.equal(formatFaiNumber(2026,'7'),'FAI-2026-0007');
 assert.deepEqual(faiCreateInput({work_order_id:'3',fai_type:'full',reason:'new_part'}),{workOrderId:'3',faiType:'full',reason:'new_part',reasonNote:null});
 assert.throws(()=>faiCreateInput({work_order_id:'3',fai_type:'full',reason:'other'}),e=>code(e)==='REASON_NOTE_REQUIRED');
 assert.throws(()=>faiCreateInput({work_order_id:'3',fai_type:'partial',reason:'process_change'}),e=>code(e)==='REASON_NOTE_REQUIRED');
 assert.equal(faiCreateInput({work_order_id:'3',fai_type:'partial',reason:'process_change',reason_note:'Kaplama tedarikçisi değişti'}).reasonNote,'Kaplama tedarikçisi değişti');
 assert.throws(()=>faiCreateInput({work_order_id:'3',fai_type:'first',reason:'new_part'}),e=>code(e)==='INVALID_FAI_TYPE');
 assert.throws(()=>faiCreateInput({work_order_id:'3',fai_type:'full',reason:'whim'}),e=>code(e)==='INVALID_FAI_REASON');
 assert.throws(()=>faiCreateInput({work_order_id:'3',fai_type:'full',reason:'new_part',status:'approved'}),e=>code(e)==='UNKNOWN_FIELD');
});

test('Form 1: known fields only, detail or assembly',()=>{
 const form=form1Input({part_number:' BLN-100 ',serial_number:'SN-1'});
 assert.deepEqual(Object.keys(form).sort(),[...FORM1_FIELDS].sort());
 assert.deepEqual([form.part_number,form.serial_number,form.detail_or_assembly,form.organization_name],['BLN-100','SN-1','detail',null]);
 assert.throws(()=>form1Input({cage_code:'X'}),e=>code(e)==='INVALID_FORM1');
 assert.throws(()=>form1Input({detail_or_assembly:'kit'}),e=>code(e)==='INVALID_FORM1');
 assert.throws(()=>form1Input([]),e=>code(e)==='INVALID_FORM1');
});

test('Form 2 and 3: row shape, decimals as strings, unique balloon numbers',()=>{
 const form2=form2Input({materials:[{name:'Al 7075',lot_no:'L-1',certificate_no:'C-1',source:'system'}],processes:[{process:'Anodik kaplama',supplier:'Kaplama A.Ş.'}],
  tests:[{name:'Basınç testi',result:'pass'}]});
 assert.deepEqual([form2.materials[0].source,form2.processes[0].source,form2.tests[0].result],['system','manual','pass']);
 assert.throws(()=>form2Input({materials:[{lot_no:'L-1'}]}),e=>code(e)==='INVALID_FORM2');
 assert.throws(()=>form2Input({tests:[{name:'x',result:'ok'}]}),e=>code(e)==='INVALID_FORM2');
 const form3=form3Input([row('1',{actual:'25.01',result:'pass'}),row('2A',{nominal:null,lower_limit:null,upper_limit:null,kind:'attribute',actual:'Uygun',result:'pass'})]);
 assert.deepEqual(form3.map(r=>[r.balloon_no,r.kind,r.result]),[['1','variable','pass'],['2A','attribute','pass']]);
 assert.throws(()=>form3Input([row('1'),row('1')]),e=>code(e)==='DUPLICATE_BALLOON_NO');
 assert.throws(()=>form3Input([row('1'),row('1'.toUpperCase())]),e=>code(e)==='DUPLICATE_BALLOON_NO');
 assert.throws(()=>form3Input([row('1',{nominal:25})]),e=>code(e)==='INVALID_FORM3');
 assert.throws(()=>form3Input([row('')]),e=>code(e)==='INVALID_BALLOON_NO');
 assert.throws(()=>faiUpdateInput({version:0,fai_type:'full',reason:'new_part',form1:{},form2:{},form3:{}}),e=>code(e)==='INVALID_FORM3');
});

test('Submit rules: characteristics present, every result entered, failures carry a nonconformance number, tests have results',()=>{
 const form2={materials:[],processes:[],tests:[]};
 assert.equal(submitProblems({form2,form3:[]}),'FAI_NO_CHARACTERISTICS');
 assert.equal(submitProblems({form2,form3:[row('1',{result:'pass'}),row('2')]}),'FAI_RESULT_MISSING');
 assert.equal(submitProblems({form2,form3:[row('1',{result:'fail',actual:'25.2'})]}),'FAI_NONCONFORMANCE_REQUIRED');
 assert.equal(submitProblems({form2,form3:[row('1',{result:'fail',actual:'25.2',nonconformance_no:'UYG-2026-0001'})]}),null);
 assert.equal(submitProblems({form2:{...form2,tests:[{name:'Basınç',result:null}]},form3:[row('1',{result:'pass'})]}),'FAI_TEST_RESULT_MISSING');
});

test('Refill merge: system measurements win; manual values kept where the system has none; extra manual rows kept',()=>{
 const previous=[row('1',{actual:'25.00',result:'pass',source:'manual'}),row('2',{actual:'Uygun',result:'pass',source:'manual'}),row('9',{actual:'x',result:'pass',source:'manual'}),
  row('8',{source:'system'})];
 const fresh=[row('1',{actual:'25.02',result:'pass'}),row('2'),row('3')];
 const merged=mergeForm3(fresh,previous);
 assert.deepEqual(merged.map(r=>[r.balloon_no,r.actual,r.result,r.source]),
  [['1','25.02','pass','system'],['2','Uygun','pass','manual'],['3',null,null,'system'],['9','x','pass','manual']]);
});

test('FAI permissions are in the admin bootstrap list',()=>{
 const codes=ADMIN_PERMISSIONS.map(([permission])=>permission);
 for(const permission of [QUALITY_PERMISSIONS.faiRead,QUALITY_PERMISSIONS.faiCreate,QUALITY_PERMISSIONS.faiSubmit,QUALITY_PERMISSIONS.faiApprove]) assert.ok(codes.includes(permission),permission);
});
