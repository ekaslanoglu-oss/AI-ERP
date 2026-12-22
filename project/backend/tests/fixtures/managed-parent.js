import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import control from '../../config/active-state.cjs';
import {runSupervisor} from '../../src/modules/backups/managed-supervisor.js';
const fixture=fileURLToPath(new URL('./managed-child.js',import.meta.url));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
process.on('message',m=>{if(m==='stop')process.emit('SIGTERM');});
try{
 await runSupervisor(process.env,{
  spawn:(_script,args,opts)=>fork(fixture,args,opts),
  activation:c=>{
   const change=async action=>{
    // Prove child runtime lease is no longer held and the maintenance port
    // exists before the mock pointer publication.
    const release=control.lock(c,'runtime');
    try{
     await sleep(350);
     const s=control.read(c),next=action==='activate'?{db:'erp_live_'+'b'.repeat(20),docs:null}:s.previous;
     control.write(c,{...s,generation:s.generation+1,active:next,previous:s.active,quarantine:true,phase:'ready'});
     return control.publicState(c);
    }finally{release();}
   };
   return {activate:()=>change('activate'),rollback:()=>change('rollback')};
  }
 });
 process.exit(0);
}catch{process.exit(1);}
