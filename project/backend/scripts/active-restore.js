import dotenv from 'dotenv';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import managed from '../config/managed-state.cjs';
import control from '../config/active-state.cjs';
import {createActivation} from '../src/modules/backups/activation.js';
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
const c=process.env,[action,id]=process.argv.slice(2);
async function confirm(text){if(!process.stdin.isTTY)throw Error('ACTIVATION_INTERACTIVE_REQUIRED');const r=createInterface({input:process.stdin,output:process.stdout});try{if(await r.question(`Onay için ${text} yazın: `)!==text)throw Error('ACTIVATION_CANCELLED');}finally{r.close();}}
try{
 if(action==='init'){control.baseline(c);await confirm('YEREL KURULUM');await createActivation(c).checkCluster();control.init(c);console.log('Yerel aktif geri yükleme denetimi oluşturuldu.');}
 else if(action==='status')console.log(JSON.stringify(control.publicState(c),null,2));
 else if(action==='quarantine-status')console.log(JSON.stringify(await createActivation(c).quarantineStatus(),null,2));
 else if(action==='quarantine-release'){
  const reference=process.argv[4];
  if(!/^\d+$/.test(id||'')||process.argv.length!==5)throw Error('ACTIVATION_RECONCILIATION_REFERENCE');
  console.log('ERP ve diger yazicilar kapali olmali. Brevo gecmisini ve yedekten sonra dis sistemlerdeki olaylari inceleyin. Bekleyen outbox olaylari yeniden islenebilir. Dis mutabakat otomatik yapilmaz.');
  await confirm('MUTABAKAT TAMAM');
  console.log(JSON.stringify(await createActivation(c).releaseQuarantine(Number(id),reference),null,2));
 }
 else if(action==='managed-status'){
  const m=managed.read(c);console.log(JSON.stringify({active:control.publicState(c),managed:m?{action:m.action,generation:m.generation,phase:m.phase,apiReadyAtRecord:m.apiReady,updatedAt:m.updatedAt,error:m.error??null}:null},null,2));
 }
 else if(action==='managed-review'){
  await confirm('DURUMU INCELEDIM');
  if(control.supervisorOwner(c))throw Error('ACTIVATION_BUSY');
  const release=control.lock(c,'runtime');let releaseOp;
  try{
   releaseOp=control.lock(c,'operation');
   const status=control.publicState(c);
   if(status.phase!=='ready')throw Error('ERP_MAINTENANCE');
   const prior=managed.read(c);
   if(!prior)throw Error('MANAGED_STATE_INVALID');
   await createActivation(c).checkCluster();
   control.audit(c,'managed-operator-reviewed',{operation:prior.id,generation:status.generation});
   managed.write(c,{...prior,phase:'failed',apiReady:false});
   console.log('Yönetilen işlem otomatik yeniden denenmeyecek. Aktif durumu doğrulayıp npm start kullanın.');
  }finally{try{releaseOp?.();}finally{release();}}
 }
 else if(action==='reap'){await confirm('KILIT KONTROL');console.log(control.reap(c,id)?'Sonlanmış süreç kilidi arşivlendi.':'Kilit yok.');}
 else if(['activate','rollback','recover'].includes(action)){
  console.log('ERP API, ayrı çalışma alanı ve diğer DB yazıcıları kapalı olmalı. Geri dönüşte yeni kayıtlar birleştirilmez. E-posta ve otomatik teslimler karantinada kalır.');
  await confirm(action==='activate'?'YEDEGE GEC':action==='rollback'?'GERI DON':'BAKIMI KURTAR');
  const a=createActivation(c);console.log(JSON.stringify(await (action==='activate'?a.activate(id):action==='rollback'?a.rollback():a.recover()),null,2));
 }else throw Error('ACTIVATION_INVALID_COMMAND');
}catch(e){const code=typeof e.message==='string'&&/^(ACTIVATION_[A-Z_]+|MANAGED_[A-Z_]+|ERP_MAINTENANCE)$/.test(e.message)?e.message:'ACTIVATION_FAILED';console.error(code+' — Durumu kontrol edin. Veritabanını veya kilitleri elle silmeyin.');process.exitCode=1;}
