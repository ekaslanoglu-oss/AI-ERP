import test from 'node:test';
import assert from 'node:assert/strict';
import { reportPeriod,reportReader,REPORT_ROWS } from '../../src/core/report.js';
import { createReports } from '../../src/modules/reports/index.js';
test('Report period: both days included, real dates only, limited length',()=>{
 assert.deepEqual(reportPeriod({from:'2026-12-01',to:'2026-12-01'}),{from:'2026-12-01',to:'2026-12-01'});
 for(const query of [{},{from:'2026-02-29',to:'2026-03-01'},{from:['2026-01-01','x'],to:'2026-01-02'},{from:'2026-01-02',to:'2026-01-01'}]) assert.throws(()=>reportPeriod(query),/INVALID_(REPORT_PERIOD|FILTER)/);
 assert.throws(()=>reportPeriod({from:'2020-01-01',to:'2026-01-01'}),/REPORT_PERIOD_TOO_LONG/);
});
test('Report reader: extra row marks the table as cut, decimals are trimmed, a transaction is required',async()=>{
 const t={sequelize:{query:async()=>Array.from({length:REPORT_ROWS+1},()=>({q:'1.5000',n:null}))}};
 const table=await reportReader(t,{from:'a',to:'b'}).table('SELECT 1',['q','n']);
 assert.deepEqual([table.rows.length,table.truncated,table.rows[0]],[REPORT_ROWS,true,{q:'1.5',n:null}]);
 assert.throws(()=>reportReader(null,{}));
});
test('Reports service: people flag follows the permission, unknown report is 404',async()=>{
 const seen=[],service=createReports({transaction:async(_o,work)=>work({})},{production:async(_t,period,options)=>{seen.push([period,options]);return {summary:{},tables:{}};}});
 const query={from:'2026-12-01',to:'2026-12-31'};
 await service.read({permissions:[]},'production',query);await service.read({permissions:['reports.production-people.read']},'production',query);
 assert.deepEqual(seen.map(([,o])=>o.people),[false,true]);
 await assert.rejects(service.read({permissions:[]},'toString',query),/NOT_FOUND/);
});
