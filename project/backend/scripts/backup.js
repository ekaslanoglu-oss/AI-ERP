import 'dotenv/config';
import {vault,notify} from '../src/modules/backups/index.js';
const [action,name]=process.argv.slice(2);
try{
 if(action==='alert-test'){
  if(!await notify(process.env,'test'))throw Error('ALERT_NOT_SET');
  console.log('Bildirim isteği kabul edildi.');
 }else{
 const v=await vault();
 switch(action){
  case 'drill':{
   if(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',day:'2-digit'}).format(new Date())!=='02')break;
   if(process.env.BACKUP_DRILL_HOST!=='isolated'||process.env.DATABASE_URL)throw Error('ISOLATION_REQUIRED');
   const latest=(await v.status()).items.find(i=>/^(daily|monthly|weekly)-/.test(i.name));
   if(!latest||Math.abs(Date.now()-Date.parse(latest.at))>48*3600000)throw Error('NO_RECENT_BACKUP');
   console.log(await v.restore(latest.name));
   break;
  }
  case 'reconcile':console.log(await v.reconcile());break;
  case 'status':console.log(await v.status());break;
  case 'retention-preview':console.log(await v.prune());break;
  case 'create':console.log(await v.create('cli','release'));break;
  case 'tick':console.log(await v.tick()||'Zamanı gelmedi veya bugün yedek alındı.');break;
  case 'verify':console.log(await v.verify('cli',name));break;
  case 'restore-test':console.log(await v.restore(name));break;
  default:throw Error();
 }
 }
}catch(e){
 if(action!=='alert-test'&&e.status!==409)await notify(process.env,'backup.failed').catch(()=>console.error('Dış bildirim başarısız.'));
 console.error('Yedek işlemi tamamlanamadı.',e.code==='BACKUP_BUSY'?'Başka işlem sürüyor.':'Yapılandırmayı, araçları ve olay kaydını kontrol edin.');process.exitCode=1;}
