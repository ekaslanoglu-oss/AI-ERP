import test from 'node:test';
import assert from 'node:assert/strict';
import {istanbulTarget,drillCommand,localForInput} from '../src/features/backups/pitr-view.js';
const c={baseId:'b-1760000000000-aaaaaaaaaaaaaaaa',markId:'m-1760000000001-bbbbbbbbbbbbbbbb',from:'2026-12-20T12:00:00.000Z',to:'2026-12-20T12:05:00.000Z'};
test('İstanbul saati UTC olarak çevrilir, taşan tarih reddedilir',()=>{
 assert.equal(istanbulTarget('2026-12-20T15:02:30'),'2026-12-20T12:02:30.000Z');
 assert.equal(istanbulTarget('2026-02-30T15:02'),null);
 assert.equal(localForInput(c.from),'2026-12-20T15:00:00');
});
test('Sadece doğrulanmış kimlik biçimi, açık aralık ve güvenli portla komut hazırlanır',()=>{
 assert.match(drillCommand(c,'2026-12-20T15:02',55434),/--target=2026-12-20T12:02:00.000Z/);
 for(const time of ['2026-12-20T15:00','2026-12-20T15:05','2026-12-20T14:55'])assert.equal(drillCommand(c,time,55434),null);
 assert.equal(drillCommand(c,'2026-12-20T15:02',5432),null);
 assert.equal(drillCommand({...c,baseId:'../../bad'},'2026-12-20T15:02',55434),null);
});
