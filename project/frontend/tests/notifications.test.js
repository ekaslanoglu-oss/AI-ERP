import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {badgeText,markLocally,VIEWS} from '../src/features/notifications/index.js';
test('Zil sayısı ve okundu işareti',()=>{
 assert.deepEqual([badgeText(3),badgeText(99),badgeText(100)],['3','99','99+']);
 const data={items:[{key:'a',read:false},{key:'b',read:false}],unread:2,failed:[]};
 assert.deepEqual(markLocally(data,['a']),{items:[{key:'a',read:true},{key:'b',read:false}],unread:1,failed:[]});
 assert.equal(data.items[0].read,false);
});
test('Her bildirim türü menüde bulunan bir ekranı açar',async()=>{
 const app=await readFile(new URL('../src/App.jsx',import.meta.url),'utf8'), modules=['production','quality','stock','external','purchasing','machines','sales','users'];
 for(const [type,view] of Object.entries(VIEWS)) assert.ok(app.includes(`['${view}',`),type+' → '+view);
 const source=(await Promise.all(modules.map(m=>readFile(new URL(`../../backend/src/modules/${m}/alerts.js`,import.meta.url),'utf8')))).join('\n');
 const types=[...source.matchAll(/type:(?:late\?)?'(\w+)'(?::'(\w+)')?/g)].flatMap(m=>[m[1],m[2]]).concat([...source.matchAll(/alert\('(\w+)'/g)].map(m=>m[1])).filter(Boolean);
 assert.deepEqual([...new Set(types)].sort(),Object.keys(VIEWS).sort());
});
