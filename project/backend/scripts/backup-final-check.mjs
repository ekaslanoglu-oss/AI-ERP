import dotenv from 'dotenv';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import control from '../config/active-state.cjs';
import {vault} from '../src/modules/backups/service.js';
import {publicStatus} from '../pitr/status.mjs';
import {finalCheck} from '../src/modules/backups/final-check.js';
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url)),quiet:true});
let logical=null,active=null,pitr=null;
try{active=control.publicState(process.env);}catch{}
try{logical=await (await vault(control.resolve(process.env))).status();}catch{}
try{pitr=await publicStatus(process.env);}catch{}
const tool=(await Promise.all(['start.mjs','recovery.mjs','ADMASOL-Recovery.cmd'].map(name=>fs.access(new URL('../../tools/admasol-recovery/'+name,import.meta.url)).then(()=>true,()=>false)))).every(Boolean);
const output=finalCheck({logical,pitr,active,tool});
console.log(JSON.stringify(output,null,2));
if(output.state==='review')process.exitCode=2;
