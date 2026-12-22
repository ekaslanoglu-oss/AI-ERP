import * as fs from 'node:fs/promises';
import {join,relative,isAbsolute} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createBrevoProvider,isEmail} from '../../core/mail/index.js';

export const planned=/^(daily|weekly|monthly)-[0-9a-f]{8}-0000-4000-8000-0000(\d{4})(\d\d)(\d\d)\.erp$/;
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
 const st=await fs.lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error('NOT_FILE');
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
   // Exclusive publication; never overwrite a conflicting copy, including a concurrent copy.
   const fd=await fs.open(temp,'r+');try{await fd.sync();}finally{await fd.close();}
   try{await fs.link(temp,dest);}catch(e){if(e.code!=='EEXIST')throw e;}
   await fs.unlink(temp);
  }finally{await fs.rm(temp,{force:true});}
 }
 await match(dest);
 if(process.platform!=='win32'){const fd=await fs.open(mirror,'r');try{await fd.sync();}finally{await fd.close();}}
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

// Capacity is observational, not a prediction of whether a larger job fits.
export const MiB=1024*1024;
export function diskPolicy(config={}){
 const n=(k,d)=>{const raw=config[k];if(raw==null||raw==='')return d;const x=Number(raw);if(!/^\d+$/.test(String(raw))||!Number.isSafeInteger(x)||x<256||x>1048576)throw Error('BACKUP_DISK_POLICY');return x;};
 const critical=n('BACKUP_MIN_FREE_MB',256),warning=n('BACKUP_WARN_FREE_MB',2048);
 if(warning<critical)throw Error('BACKUP_DISK_POLICY');
 return {criticalBytes:critical*MiB,warningBytes:warning*MiB};
}
export async function diskState(root,policy){
 try{const s=await fs.statfs(root),free=s.bavail*s.bsize,total=s.blocks*s.bsize;
  if(!Number.isSafeInteger(free)||!Number.isSafeInteger(total)||free<0||total<free)throw Error();
  return {free,total,state:free<policy.criticalBytes?'critical':free<policy.warningBytes?'warning':'ok'};
 }catch{return {free:null,total:null,state:'unknown'};}
}
export async function requireSpace(root,policy,additional=0){
 const s=await diskState(root,policy);if(s.state==='unknown'||s.free<policy.criticalBytes+additional)throw Error('BACKUP_DISK_LOW');
}
