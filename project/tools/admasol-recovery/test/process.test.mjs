import test from 'node:test';
import assert from 'node:assert/strict';
import {run,cluster} from '../postgres.mjs';

// A launcher exits while its detached server still owns stdout/stderr.
const launcher = "const {spawn}=require('node:child_process');spawn(process.execPath,['-e','setTimeout(()=>{},3500)'],{detached:true,stdio:['ignore','inherit','inherit']}).unref();";
test('server launcher does not wait for inherited stdio handles', {timeout:8000},async()=>{
 const r=await run(process.execPath,['-e',launcher],{capture:false,timeout:2000});
 assert.deepEqual(r,{code:0,stdout:''});
});
test('captured inherited handles cannot prevent hard timeout', {timeout:9000},async()=>{
 await assert.rejects(run(process.execPath,['-e',launcher],{timeout:1000}),/PG_TOOL_TIMEOUT/);
});
test('normal commands still capture stdout and respect stdin',async()=>{
 const r=await run(process.execPath,['-e','process.stdin.pipe(process.stdout)'],{input:'hello\n'});
 assert.equal(r.stdout,'hello');
});
test('uncaptured launch failures never report success',async()=>{
 await assert.rejects(run(process.execPath,['-e','process.exit(7)'],{capture:false}),e=>e.message==='PG_TOOL_FAILED'&&e.pgExitCode===7);
});
test('pg_ctl start waits for readiness without inheritable pipes',async()=>{
 const calls=[];
 const pg=cluster({pg_ctl:'mock-pg-ctl'},async(binary,args,opts)=>{calls.push({binary,args,opts});return {code:0,stdout:''};});
 await pg.start('/private/new/data','/private/new/postgres.log');
 assert.deepEqual(calls,[{binary:'mock-pg-ctl',args:['-D','/private/new/data','-l','/private/new/postgres.log','-w','-t','90','start'],opts:{timeout:110000,capture:false}}]);
});
