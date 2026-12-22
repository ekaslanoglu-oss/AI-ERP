import {createRecoveryServer} from './server.mjs';
import {spawn} from 'node:child_process';
if(Number(process.versions.node.split('.')[0])<22){console.error('Node.js 22 veya daha yeni surum gerekli.');process.exit(1);}
const run=createRecoveryServer();
run.server.on('error',()=>{console.error('Recovery Tool baslatilamadi. 17643 portu dolu olabilir.');process.exitCode=1;});
run.server.listen(17643,'127.0.0.1',()=>{
 console.log('\nADMASOL Recovery Tool 10.7\n'+run.origin+'\n\nOturum kodu (yalnizca kendi yerel ekraniniza girin):\n'+run.token+'\n\nIslem bitmeden pencereyi kapatmayin.\n');
 if(process.platform==='win32'){const p=spawn('cmd.exe',['/d','/c','start','','http://127.0.0.1:17643'],{stdio:'ignore',windowsHide:true});p.on('error',()=>{});}
});
function stop(){if(run.busy()){console.log('Kurtarma suruyor; tamamlanmadan kapatmayin.');return;}run.server.close(()=>process.exit(0));}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
