import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {findScreens,flatResults,RECORDS} from '../src/features/search/index.js';
const screens=[['work-orders','İş emirleri','Üretim'],['orders','Siparişler','Satış']];
test('Ekran adı Türkçe harfe göre bulunur; boş aramada liste yok',()=>{
 assert.deepEqual(findScreens(screens,'İŞ EM').map(x=>x[0]),['work-orders']);assert.deepEqual(findScreens(screens,''),[]);
});
test('Kayıtlar önce, ekranlar sonra; başlık ilk satırda, "daha fazla" son satırda; menüde olmayan ekranın kaydı gizli',()=>{
 const groups=[{type:'work_order',more:true,items:[{id:'1',title:'IE-1',text:''},{id:'2',title:'IE-2',text:''}]},{type:'risk',more:false,items:[{id:'3',title:'R',text:''}]},{type:'bilinmeyen',items:[{id:'4'}]}];
 const rows=flatResults(groups,screens.slice(0,1),view=>view==='work-orders');
 assert.deepEqual(rows.map(r=>[r.key,r.heading,Boolean(r.more),r.view]),[['work_order:1','İş emri',false,'work-orders'],['work_order:2',null,true,'work-orders'],['screen:work-orders','Ekranlar',false,'work-orders']]);
});
test('Sunucudaki her kayıt türünün ekranı var ve ekran kaydı açabiliyor',async()=>{
 const [app,sources]=await Promise.all(['../src/App.jsx','../../backend/src/modules/search/sources.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert.deepEqual([...sources.matchAll(/\['(\w+)',\[/g)].map(m=>m[1]).sort(),Object.keys(RECORDS).sort());
 for(const [,view] of Object.values(RECORDS)) {assert.ok(app.includes(`['${view}',`),view);
  assert.match(app.split('\n').find(line=>line.includes(`{view==='${view}'&&<`)),/initialId=|initial=/,view);}
});
