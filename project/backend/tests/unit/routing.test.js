// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// İş emri planı şemaları.
import { planInput,releaseInput,templateQuery } from '../../src/modules/production/plan.schemas.js';
// Tanım listesi alan ayrıştırıcıları.
import { pattern,reference } from '../../src/core/definitions.js';
// Hata kodunu yakalar.
const code=work=>{try{work();return null;}catch(error){return error.code;}};
const base={version:0,operations:[]};

test('Plan input: no method on the cover (K-069), four executions, decimals as strings, operation and sheet shape',()=>{
 // İmalat yöntemi kapakta yok: alan gönderilirse bilinmeyen alan; yöntem adımın yapılışında.
 assert.equal('method' in planInput(base).cover,false);
 assert.equal(code(()=>planInput({...base,method:'in_house'})),'UNKNOWN_FIELD');
 for(const execution of ['purchase','in_house','external_process','subcontract']) assert.equal(planInput({...base,operations:[{execution,operation_type_id:'1'}]}).operations[0].execution,execution);
 assert.equal(code(()=>planInput({...base,measurement_ratio:20})),'INVALID_MEASUREMENT_RATIO');
 assert.equal(code(()=>planInput({...base,measurement_ratio:'150'})),'INVALID_MEASUREMENT_RATIO');
 assert.equal(planInput({...base,measurement_ratio:'20'}).cover.measurement_ratio,'20');
 assert.equal(code(()=>planInput({...base,target_date:'2026-02-30'})),'INVALID_DATE');
 assert.equal(code(()=>planInput({...base,operations:[{execution:'outside'}]})),'INVALID_OPERATION');
 assert.equal(code(()=>planInput({...base,operations:[{execution:'in_house',operation_type_id:'1',price:'1'}]})),'UNKNOWN_FIELD');
 const op={execution:'in_house',operation_type_id:'1',sheet:{cycle_minutes:'5',setup_minutes:'120,5'}};
 assert.equal(code(()=>planInput({...base,operations:[op]})),'INVALID_MINUTES');
 const parsed=planInput({...base,operations:[{...op,sheet:{cycle_minutes:'5',setup_minutes:'120',sub_operations:[' Mengene bağlama ','Finiş']}}]});
 assert.deepEqual(parsed.operations[0].sheet.sub_operations,['Mengene bağlama','Finiş']);
 assert.equal(code(()=>planInput({...base,operations:Array.from({length:61},()=>({execution:'in_house',operation_type_id:'1'}))})),'INVALID_OPERATIONS');
 assert.equal(planInput({...base,reason:'  '}).reason,null);
});

test('Release needs the material declaration; template query is an allowlist',()=>{
 assert.equal(code(()=>releaseInput({version:1})),'MATERIAL_READY_REQUIRED');
 assert.equal(code(()=>releaseInput({version:1,material_ready:'true'})),'MATERIAL_READY_REQUIRED');
 assert.deepEqual(releaseInput({version:1,material_ready:true}),{version:1});
 assert.deepEqual(templateQuery({source:'method',method:'in_house',first_article:'true'}),{source:'method',method:'in_house',firstArticle:true});
 assert.equal(code(()=>templateQuery({source:'method'})),'INVALID_FILTER');
 assert.equal(code(()=>templateQuery({source:'previous',x:'1'})),'INVALID_FILTER');
});

test('Definition field parsers: upper-case codes, optional references',()=>{
 const machineCode=pattern(/^[A-Z0-9][A-Z0-9/._-]{0,29}$/,'INVALID_CODE',{upper:true});
 assert.equal(machineCode.parse(' cnc-002 '),'CNC-002');
 assert.equal(code(()=>machineCode.parse('CNC 002')),'INVALID_CODE');
 const employeeNo=pattern(/^[A-Za-z0-9/._-]{1,30}$/,'INVALID_EMPLOYEE_NO',{nullable:true});
 assert.equal(employeeNo.parse(''),null);
 assert.equal(reference('INVALID_USER').parse(''),null);
 assert.equal(code(()=>reference('INVALID_USER').parse('abc')),'INVALID_USER');
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / iş emri planı ve tanım listesi girdi doğrulaması (Adım 10; DB gerektirmez).
 */
