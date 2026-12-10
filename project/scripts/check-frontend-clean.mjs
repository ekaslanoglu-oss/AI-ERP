// Kurulu node_modules, dist ve yerel .env dosyalarına dokunmadan kilitli bağımlılıklarla doğrulama.
import {cpSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const project=fileURLToPath(new URL('../',import.meta.url));
const path=mkdtempSync(join(tmpdir(),'erp-check-'));
function run(exe,args,cwd){
 const result=spawnSync(exe,args,{cwd,stdio:'inherit',shell:process.platform==='win32'&&exe==='npm'});
 if(result.error)throw result.error;
 if(result.status!==0)throw new Error(exe+' '+args.join(' ')+' başarısız.');
}
try{
 const frontend=join(path,'frontend');
 cpSync(join(project,'frontend'),frontend,{recursive:true,filter:src=>!/(^|[\\/])(node_modules|dist|\.git|\.env[^\\/]*)$/.test(src)});
 run('npm',['ci','--include=dev','--include=optional','--no-audit','--no-fund'],frontend);
 run('npm',['run','build'],frontend);
 console.log('Temiz derleme başarılı.');
}finally{rmSync(path,{recursive:true,force:true});}
