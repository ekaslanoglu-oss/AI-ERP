import test from 'node:test';
import assert from 'node:assert/strict';
import { fold,searchTerms } from '../../src/core/search.js';
import { createSearch } from '../../src/modules/search/index.js';
test('Fold: Turkish letters and case are equal',()=>{
 for(const text of ['ÖRNEK ISIL İŞLEM','örnek ısıl işlem','Ornek Isil Islem']) assert.equal(fold(text),'ornek isil islem');
 assert.equal(fold('I\u0307ş'),'is');
});
test('Terms: short text is no search, spaces collapse, bad text is refused',()=>{
 assert.equal(searchTerms(undefined),null);assert.equal(searchTerms(' a '),null);
 assert.deepEqual(searchTerms('  SAĞ   burç burç '),{text:'sag burc burc',words:['sag','burc']});
 for(const value of [['a','b'],'x'.repeat(101),'a\u0000b']) assert.throws(()=>searchTerms(value),/INVALID_FILTER/);
});
test('Search: permissions, exact number first, limit and a failing source',async()=>{
 const row=(id,rank)=>({id,title:'T'+id,text:'',rank}), logs=[], asked=[];
 const service=createSearch([['a',['p.a'],async()=>Array.from({length:7},(_,i)=>row(String(i),2))],['b',['p.b','p.x'],async()=>[row('9',0)]],['c',['p.c'],async()=>{asked.push('c');return [row('1',0)];}],
  ['d',['p.a'],async()=>{throw Error('gizli');}],['e',['p.a'],async()=>[]]],{logger:{error:line=>logs.push(line)}});
 const result=await service.search({permissions:['p.a','p.x']},{q:'IE-1'});
 assert.deepEqual(result.groups.map(g=>[g.type,g.items.length,g.more]),[['b',1,false],['a',6,true]]);
 assert.deepEqual([result.failed,asked,Object.keys(result.groups[0].items[0])],[['d'],[],['id','title','text']]);
 assert.ok(!logs[0].includes('gizli')&&!logs[0].includes('IE-1'));
 assert.deepEqual(await service.search({permissions:['p.a']},{q:'x'}),{groups:[],failed:[]});
});
