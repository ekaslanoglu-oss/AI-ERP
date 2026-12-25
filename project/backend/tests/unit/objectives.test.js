// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput,updateInput,resultInput,explainInput,listQuery,formatObjectiveNumber,amount } from '../../src/modules/quality/objectives.js';
const code=expected=>error=>error.code===expected||error.message===expected;
// Kalite hedefleri (K-133): gövde kuralları.
test('Objectives: calculated metrics fix direction and unit; manual ones need them',()=>{
 const base={period_year:2026,metric:'defect_rate',title:' Hatalı parça ',target:'1.50',owner_staff_id:'4',notes:null};
 assert.deepEqual(createInput(base),{year:2026,metric:'defect_rate',title:'Hatalı parça',direction:'max',target:'1.5',unit:'%',ownerStaffId:'4',notes:null});
 assert.equal(createInput({...base,metric:'supplier_score',target:'80'}).direction,'min');
 assert.deepEqual((({direction,unit,target})=>[direction,unit,target])(createInput({...base,metric:'manual',direction:'min',unit:'puan',target:'250'})),['min','puan','250']);
 assert.throws(()=>createInput({...base,target:'100.01'}),code('INVALID_TARGET'));
 assert.throws(()=>createInput({...base,metric:'manual',direction:'min'}),code('INVALID_UNIT'));
 assert.throws(()=>createInput({...base,metric:'toString'}),code('INVALID_METRIC'));
 assert.throws(()=>createInput({...base,period_year:'2026'}),code('INVALID_OBJECTIVE_YEAR'));
});
test('Objectives: amounts, number format, explanation and list filters',()=>{
 for(const value of ['-1','1,5','01','1.234','','1e3',5]) assert.throws(()=>amount(value,'X'),code('X'),String(value));
 assert.equal(amount('0','X'),'0');assert.equal(formatObjectiveNumber(2026,'7'),'HDF-2026-0007');
 assert.throws(()=>explainInput({version:0,miss_id:'1',cause:'x',plan:''}),code('INVALID_PLAN'));
 assert.throws(()=>updateInput({version:0,title:'x',target:'5',owner_staff_id:'1',metric:'manual'}));
 assert.throws(()=>resultInput({version:0,value:'5',measured_on:'2026-02-30'}),code('INVALID_MEASURED_ON'));
 assert.equal(listQuery({}).status,'active');assert.throws(()=>listQuery({attention:'x'}),code('INVALID_FILTER'));assert.throws(()=>listQuery({year:'26'}),code('INVALID_FILTER'));
});
