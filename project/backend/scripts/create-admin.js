import readline from 'node:readline';
import { createInterface } from 'node:readline/promises';
import { sequelize,models,checkReadiness } from '../src/config/database-sequelize.js';
import { bootstrapAdmin } from '../src/modules/auth/index.js';
function hidden(prompt) {
 if(!process.stdin.isTTY) throw new Error('Parola için etkileşimli terminal gerekli.');
 process.stdout.write(prompt); readline.emitKeypressEvents(process.stdin);
 process.stdin.setRawMode(true); process.stdin.resume();
 return new Promise((resolve,reject)=>{
  let value='';
  function finish(error) {process.stdin.off('keypress',key);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');error?reject(error):resolve(value);}
  function key(text,event={}) {
   if(event.ctrl&&event.name==='c') return finish(new Error('İptal edildi.'));
   if(event.name==='return'||event.name==='enter') return finish();
   if(event.name==='backspace') value=[...value].slice(0,-1).join('');
   else if(text&&!event.ctrl&&!event.meta&&!/[\r\n\x00-\x1f]/.test(text)) value+=text;
  }
  process.stdin.on('keypress',key);
 });
}
try {
 if(!sequelize || !(await checkReadiness()).migrationsReady) throw new Error('Önce doğru DB ve migration kurulmalı.');
 const rl=createInterface({input:process.stdin,output:process.stdout});
 const email=await rl.question('Yönetici e-postası: ');
 const fullName=await rl.question('Ad soyad: '); rl.close();
 const password=await hidden('Parola (12–128 karakter; görünmez): ');
 const repeat=await hidden('Parola tekrar: ');
 if(password!==repeat) throw new Error('Parolalar eşleşmiyor.');
 const user=await bootstrapAdmin(sequelize,models,{email,fullName,password});
 console.log('İlk yönetici oluşturuldu. Kullanıcı ID:',user.id);
} catch(error) {
 console.error(error.name.startsWith('Sequelize')?'Kurulum başarısız; DB şema/yetkisini kontrol edin.':error.message);
 process.exitCode=1;
} finally {await sequelize?.close();}
