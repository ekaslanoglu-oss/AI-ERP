// Satın alma kalite şartları (K-144): formdaki seçim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chosenRequirements,requirementEdits,appliesTo } from '../src/features/purchasing/requirements.js';
const r=(id,kinds,active=true)=>({id,active,...Object.fromEntries(kinds.map(k=>['for_'+k,true]))});
const all=[r('1',['material']),r('2',['material','service']),r('3',['subcontract']),r('4',['material'],false)], ids=list=>list.map(x=>x.id);
test('Requirements follow the line kinds; removed and added ones are kept',()=>{
 assert.deepEqual(ids(chosenRequirements(all,{kinds:['material']})),['1','2']);
 assert.deepEqual(ids(chosenRequirements(all,{kinds:['material'],removed:['1'],added:['3']})),['2','3']);
 assert.deepEqual(ids(chosenRequirements(all,{kinds:['service']})),['2']);
});
test('Opening a saved draft gives back exactly its own requirements, passive ones included',()=>{
 for(const saved of [['2','3','4'],[],['1','2']]) {const edits=requirementEdits(all,saved.map(id=>({id})),['material']);assert.deepEqual(ids(chosenRequirements(all,{kinds:['material'],...edits})),saved);}
 assert.deepEqual(ids(chosenRequirements(all,{kinds:['material'],...requirementEdits(all,null,['material'])})),['1','2']);
});
test('A requirement names its line kinds only when it covers a part of the order',()=>{
 assert.deepEqual(appliesTo({line_kinds:['material']},['material','service']),['material']);assert.deepEqual(appliesTo({line_kinds:['material']},['material']),[]);assert.deepEqual(appliesTo({line_kinds:['part']},['material']),[]);
});
