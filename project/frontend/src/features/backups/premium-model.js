// Read-only presentation helpers. Never calculate a protection score or infer recovery success.
import {archiveDateRange,istanbulDay} from './archive-view.js';
import {backupKind} from './backup-view.js';
export const archiveSeriesKinds=[{key:'manual',label:'Manuel',color:'manual'},{key:'daily',label:'Günlük',color:'daily'},{key:'weekly',label:'Haftalık',color:'weekly'},{key:'monthly',label:'Aylık',color:'monthly'},{key:'release',label:'Sürüm',color:'release'},{key:'other',label:'Diğer',color:'other'}];
export function archiveInsights(items,current,days=7,now=new Date().toISOString()){
 if(!current||!Array.isArray(items)||![7,30].includes(days))return null;
 const {from,to}=archiveDateRange(days,now);if(!from||!to)return null;
 const counts=Object.fromEntries(archiveSeriesKinds.map(k=>[k.key,0])),buckets=[];
 for(let i=0;i<days;i++){const date=new Date(from+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+i);buckets.push({day:date.toISOString().slice(0,10),count:0});}
 const byDay=new Map(buckets.map(x=>[x.day,x]));let excluded=0;
 for(const item of items){
  const day=istanbulDay(item?.at);if(!day){excluded++;continue;}
  const bucket=byDay.get(day);if(!bucket)continue;
  bucket.count++;const kind=backupKind(item?.name);counts[Object.hasOwn(counts,kind)?kind:'other']++;
 }
 const total=buckets.reduce((s,x)=>s+x.count,0);
 return {from,to,buckets,total,excluded,peak:Math.max(1,...buckets.map(b=>b.count)),kinds:archiveSeriesKinds.map(k=>({...k,count:counts[k.key]}))};
}
export function capacityObservation(capacity){
 if(!capacity||!['ok','warning','critical'].includes(capacity.state)||!Number.isFinite(capacity.total)||capacity.total<=0||!Number.isFinite(capacity.free)||capacity.free<0||capacity.free>capacity.total)return null;
 const occupied=capacity.total-capacity.free;
 return {occupied,total:capacity.total,free:capacity.free,percent:occupied/capacity.total*100};
}
export function historyCounts(rows){
 if(!Array.isArray(rows))return null;
 const groups={vault:0,recovery:0,activation:0,other:0};let failed=0;
 for(const e of rows){const key=Object.hasOwn(groups,e?.source)?e.source:'other';groups[key]++;if(e?.error||String(e?.event).includes('failed'))failed++;}
 return {total:rows.length,failed,groups};
}
export function comparisonScale(active,target){
 if(typeof active!=='string'||typeof target!=='string'||!/^\d+$/.test(active)||!/^\d+$/.test(target)||active.length>64||target.length>64)return null;
 const a=BigInt(active),b=BigInt(target),max=a>b?a:b;
 if(!max)return {active:0,target:0};
 return {active:Number(a*10000n/max)/100,target:Number(b*10000n/max)/100};
}
