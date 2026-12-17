import * as fs from 'node:fs/promises';
import {join,relative,isAbsolute} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createBrevoProvider,isEmail} from '../../core/mail/index.js';

export const planned=/^(daily|weekly|monthly)-00000000-0000-4000-8000-0000(\d{4})(\d\d)(\d\d)\.erp$/;
export const inside=(a,b)=>{
 const r=relative(a,b);
 return !r||(!isAbsolute(r)&&r!=='..'&&!/^\.\.[/\\]/.test(r));
};
export async function separate(path,others){
 if(!isAbsolute(path))throw Error('ABSOLUTE_PATH');
 const dest=await fs.realpath(path);
 if(!(await fs.stat(dest)).isDirectory()||others.some(x=>inside(x,dest)||inside(dest,x)))throw Error('SEPARATE_PATH');
 return dest;
}
export async function digest(path){
 if(!(await fs.lstat(path)).isFile())throw Error('NOT_FILE');
 const hash=createHash('sha256');
 await pipeline(createReadStream(path),hash);
 return hash.digest('hex');
}
export async function replicate(root,mirror,name,check){
 const src=join(root,name),dest=join(mirror,name);
 await check(src,name);
 const match=async path=>{
  await check(path,name);
  if(await digest(src)!==await digest(path))throw Error('COPY_MISMATCH');
 };
 try{await fs.lstat(dest);}catch(e){
  if(e.code!=='ENOENT')throw e;
  const temp=dest+'.'+randomUUID()+'.partial';
  try{
   await fs.copyFile(src,temp,fs.constants.COPYFILE_EXCL);
   await match(temp);
   await fs.rename(temp,dest);
  }finally{await fs.rm(temp,{force:true});}
 }
 await match(dest);
}
export function expired(name,day){
 const m=planned.exec(name);
 if(!m)return false;
 const [,kind,y,mo,d]=m;
 const dt=new Date(Date.UTC(+y,+mo-1,+d));
 if(dt.toISOString().slice(0,10).replaceAll('-','')!==y+mo+d)return false;
 if(kind==='monthly')dt.setUTCFullYear(dt.getUTCFullYear()+1);
 else dt.setUTCDate(dt.getUTCDate()+(kind==='daily'?30:84));
 return dt.toISOString().slice(0,10).replaceAll('-','')<=day;
}
const alertLabels={
 test:'Test bildirimi',
 'backup.failed':'Yedekleme veya kurtarma komutu başarısız',
 'create.failed':'Yedekleme başarısız',
 'verify.failed':'Yedek doğrulaması başarısız',
 'copy.failed':'İkinci kopya başarısız',
 'restore.failed':'Test geri yüklemesi başarısız',
 'prune.failed':'Saklama işlemi başarısız'
};
const value=(config,key)=>String(config[key]??'').trim();
export function alertConfigured(config){
 return config.MAIL_ENABLED==='true'&&Boolean(value(config,'BREVO_API_KEY'))&&
  isEmail(value(config,'MAIL_FROM'))&&isEmail(value(config,'BACKUP_ALERT_EMAIL'));
}
export async function notify(config,event,send=fetch){
 const to=value(config,'BACKUP_ALERT_EMAIL');
 if(!to)return false;
 if(!alertConfigured(config))throw Error('ALERT_CONFIG');
 const label=Object.hasOwn(alertLabels,event)?alertLabels[event]:'Yedekleme işlemi başarısız';
 const at=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'medium'}).format(new Date());
 const subject=event==='test'?'ADMASOL ERP | Yedekleme bildirim testi':'ADMASOL ERP | Yedekleme uyarısı';
 const instruction=event==='test'?'Bu bir deneme bildirimidir.':'Yedekleme ekranını ve olay kayıtlarını kontrol edin.';
 const provider=createBrevoProvider({enabled:true,apiKey:value(config,'BREVO_API_KEY'),from:value(config,'MAIL_FROM'),fromName:value(config,'MAIL_FROM_NAME')||'ADMASOL ERP',replyTo:value(config,'MAIL_REPLY_TO')||undefined},{fetchImpl:send});
 const result=await provider.send({to,subject,providerKey:randomUUID(),
  textContent:`${label}\nTarih (İstanbul): ${at}\n${instruction}`,
  htmlContent:`<p><strong>${label}</strong></p><p>Tarih (İstanbul): ${at}</p><p>${instruction}</p>`});
 if(result.status!=='accepted')throw Error(result.status==='unknown'?'ALERT_OUTCOME_UNKNOWN':'ALERT_FAILED');
 return true;
}
