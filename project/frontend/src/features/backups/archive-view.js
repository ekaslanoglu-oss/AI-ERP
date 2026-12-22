// Yedek arşivi için salt okunur sunum modeli. API veya disk işlemi içermez.
import {backupKind,backupLabel,dateLabel} from './backup-view.js';

export const archiveTypes=[
 ['all','Tüm yedek türleri'],['auto','Tüm otomatik yedekler'],['daily','Günlük otomatik'],['weekly','Haftalık otomatik'],['monthly','Aylık otomatik'],['manual','Manuel'],['release','Sürüm güvenlik yedeği']
];
export const defaultArchiveQuery={search:'',type:'all',from:'',to:'',copies:'all',sort:'newest'};
const pattern=/^(manual|daily|weekly|monthly|release)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.erp$/;
const validBytes=value=>Number.isSafeInteger(value)&&value>=0;
const validStamp=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const normalize=value=>String(value??'').toLocaleLowerCase('tr-TR').trim();
export const validArchiveName=value=>typeof value==='string'&&pattern.test(value);
export function istanbulDay(value){
 if(!validStamp(value))return null;
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));
 const get=type=>p.find(x=>x.type===type)?.value;
 return get('year')+'-'+get('month')+'-'+get('day');
}

// Inclusive calendar days in Istanbul; not browser-local or rolling 24-hour intervals.
export function archiveDateRange(days,now=new Date().toISOString()){
 const today=istanbulDay(now);
 if(!today||![1,7,30].includes(days))return {from:'',to:''};
 const start=new Date(today+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-(days-1));
 return {from:start.toISOString().slice(0,10),to:today};
}
export function validDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function archiveCopy(state,present,stale=false){
 if(stale)return {key:'unknown',label:'Güncel değil',tone:'warn'};
 if(state==='off')return {key:'off',label:'Tanımlı değil',tone:'warn'};
 if(state==='unavailable')return {key:'unavailable',label:'Erişilemiyor',tone:'bad'};
 if(state!=='reachable')return {key:'unknown',label:'Bilinmiyor',tone:'warn'};
 if(present===true)return {key:'present',label:'Dosya mevcut',tone:'neutral'};
 if(present===false)return {key:'missing',label:'Dosya eksik',tone:'warn'};
 return {key:'unknown',label:'Bilinmiyor',tone:'warn'};
}
export function archiveInventory(items,state={}){
 const rows=Array.isArray(items)?items:[];
 const count=rows.length;
 const total=rows.every(i=>validBytes(i.bytes))?rows.reduce((sum,i)=>sum+i.bytes,0):null;
 const copy=key=>{
  const store=key==='copyPresent'?state.mirrorState:state.offsiteState;
  if(state.stale||store!=='reachable')return {count:null,total:count,...archiveCopy(store,undefined,state.stale)};
  const present=rows.filter(i=>i[key]===true).length,missing=rows.filter(i=>i[key]===false).length;
  return {count:present,total:count,missing,unknown:count-present-missing,tone:count&&present===count?'neutral':'warn',label:present+'/'+count+' dosya mevcut'};
 };
 return {count,total:validBytes(total)?total:null,mirror:copy('copyPresent'),offsite:copy('offsitePresent')};
}
export function archiveQuery(items,query=defaultArchiveQuery,state={}){
 const q={...defaultArchiveQuery,...query};
 const invalid=(q.from&&!validDay(q.from))||(q.to&&!validDay(q.to))||(q.from&&q.to&&q.from>q.to);
 if(invalid)return {rows:[],error:'Başlangıç ve bitiş tarihlerini kontrol edin.'};
 const search=normalize(q.search);
 const rows=(Array.isArray(items)?items:[]).filter(i=>{
  const kind=backupKind(i.name);
  if(q.type!=='all'&&(q.type==='auto'?!['daily','weekly','monthly'].includes(kind):kind!==q.type))return false;
  const day=istanbulDay(i.at);
  if((q.from||q.to)&&(!day||q.from&&day<q.from||q.to&&day>q.to))return false;
  if(search&&!normalize([i.name,backupLabel(i.name),dateLabel(i.at),day].join(' ')).includes(search))return false;
  const m=archiveCopy(state.mirrorState,i.copyPresent,state.stale).key;
  const o=archiveCopy(state.offsiteState,i.offsitePresent,state.stale).key;
  if(q.copies==='mirrorMissing'&&m!=='missing')return false;
  if(q.copies==='offsiteMissing'&&o!=='missing')return false;
  if(q.copies==='bothPresent'&&(m!=='present'||o!=='present'))return false;
  if(q.copies==='attention'&&m==='present'&&o==='present')return false;
  return true;
 });
 // Bilinmeyen tarih/boyut her sıralamada sona düşer; sunucu dizisi değiştirilmez.
 const numeric=(a,b,ascending,valid,project)=>{
  const av=valid(a),bv=valid(b);
  if(av!==bv)return av?-1:1;
  return av?(ascending?1:-1)*(project(a)-project(b)):0;
 };
 rows.sort((a,b)=>{
  const c=q.sort==='largest'||q.sort==='smallest'?numeric(a.bytes,b.bytes,q.sort==='smallest',validBytes,x=>x):numeric(a.at,b.at,q.sort==='oldest',validStamp,Date.parse);
  return c||String(a.name).localeCompare(String(b.name));
 });
 return {rows,error:''};
}
export function archivePage(rows,page,size){
 const limit=[10,20,50].includes(size)?size:10;
 const pages=Math.max(1,Math.ceil(rows.length/limit));
 const index=Math.min(Math.max(0,Number.isInteger(page)?page:0),pages-1);
 return {index,pages,limit,rows:rows.slice(index*limit,(index+1)*limit),from:rows.length?index*limit+1:0,to:Math.min(rows.length,(index+1)*limit)};
}
// DİKKAT: Bu kimlik bir içerik hash'i değildir. Yalnızca aynı envanter gözlemiyle
// ilişkilendirmek için kullanılır; eski sunucu olayları dosyaya otomatik mal edilmez.
export function archiveIdentity(item){
 return validArchiveName(item?.name)&&validStamp(item.at)&&validBytes(item.bytes)?JSON.stringify([item.name,item.at,item.bytes]):null;
}
export function archiveVerification(item,result,at){
 const identity=archiveIdentity(item);
 if(!identity||result?.name!==item.name||!Number.isSafeInteger(result.documents)||result.documents<0||!validStamp(at))return null;
 const metadata=result.metadata;
 return {identity,state:'ok',at,documents:result.documents,startedAt:validStamp(metadata?.startedAt)?metadata.startedAt:null,release:typeof metadata?.release==='string'?metadata.release.slice(0,80):null};
}
export function archiveFailure(item,at){
 const identity=archiveIdentity(item);
 return identity&&validStamp(at)?{identity,state:'failed',at}:null;
}
export function visibleVerification(item,result,stale){
 return !stale&&result&&archiveIdentity(item)===result.identity&&result.identity?result:null;
}
export function pruneVerification(items,results){
 const next={};for(const item of items??[]){const row=visibleVerification(item,results[item.name],false);if(row)next[item.name]=row;}
 return next;
}
export function archiveActions({item,current,actionBusy,storageBusy,recoveryBusy,canRecover}){
 const base=current===true&&validArchiveName(item?.name)&&!actionBusy;
 return {verify:base&&!storageBusy&&archiveIdentity(item)!==null,download:base,recover:base&&!storageBusy&&!recoveryBusy&&canRecover===true};
}
