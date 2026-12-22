import {fail,iso,idPattern,safeDb,numericId,segmentName} from './storage.mjs';
const hex=/^[0-9A-F]{1,8}\/[0-9A-F]{1,8}$/;
export function lsn(value){
 if(typeof value!=='string'||!hex.test(value))fail('PITR_LSN');
 const [a,b]=value.split('/');return (BigInt('0x'+a)<<32n)+BigInt('0x'+b);
}
export const validSegSize=n=>Number.isSafeInteger(n)&&n>=1048576&&n<=1073741824&&(n&(n-1))===0;
const validTimeline=n=>Number.isSafeInteger(n)&&n>0&&n<=0xffffffff;
const H=n=>n.toString(16).toUpperCase().padStart(8,'0');
export function segments(tli,size,start,end,{max=100000}={}){
 if(!validTimeline(tli)||!validSegSize(size))fail('PITR_WAL_RANGE');
 const a=lsn(start),b=lsn(end),s=BigInt(size),per=0x100000000n/s;
 if(b<=a)fail('PITR_WAL_RANGE');
 const first=a/s,last=(b-1n)/s;
 if(last-first+1n>BigInt(max))fail('PITR_RANGE_TOO_LARGE');
 const result=[];for(let i=first;i<=last;i++)result.push(H(tli)+H(i/per)+H(i%per));return result;
}
export function rangeFromManifest(m){
 if(!m||!Array.isArray(m['WAL-Ranges'])||m['WAL-Ranges'].length!==1)fail('PITR_TIMELINE_UNSUPPORTED');
 const r=m['WAL-Ranges'][0],timeline=r.Timeline;
 if(!validTimeline(timeline)||lsn(r['Start-LSN'])>=lsn(r['End-LSN']))fail('PITR_WAL_RANGE');
 return {timeline,startLsn:r['Start-LSN'],endLsn:r['End-LSN']};
}
export const runtimeLimits={max_connections:[1,1000],max_prepared_transactions:[0,1000],max_locks_per_transaction:[10,4096],max_worker_processes:[0,256],max_wal_senders:[0,256],max_replication_slots:[0,256]};
export function runtime(v){
 if(!v||Object.entries(runtimeLimits).some(([k,[lo,hi]])=>!Number.isInteger(v[k])||v[k]<lo||v[k]>hi))fail('PITR_RUNTIME_UNSUPPORTED');
 return Object.fromEntries(Object.keys(runtimeLimits).map(k=>[k,v[k]]));
}
const goodHash=x=>x&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&/^[a-f0-9]{64}$/.test(x.sha256||'');
const identity=(x,kind,cluster)=>x&&x.version===1&&x.cluster===cluster&&numericId(cluster)&&typeof x.id==='string'&&idPattern.test(x.id)&&x.id.startsWith(kind+'-');
const generation=x=>Number.isSafeInteger(x.generation)&&x.generation>=0&&safeDb(x.database)&&typeof x.documentsConfigured==='boolean';
export function baseMeta(x,cluster){
 if(!identity(x,'b',cluster)||!generation(x)||x.major!==17||!iso(x.startedAt)||!iso(x.finishedAt)||x.startedAt>x.finishedAt||!validTimeline(x.timeline)||!validSegSize(x.segmentSize)||lsn(x.startLsn)>=lsn(x.endLsn)||!goodHash(x.pack))fail('PITR_BASE_META');
 runtime(x.runtime);return x;
}
export const committedBoundary='committed-heartbeat-v1';
export function markMeta(x,cluster){
 if(!identity(x,'m',cluster)||!generation(x)||!iso(x.at)||!validTimeline(x.timeline)||!validSegSize(x.segmentSize)||!segmentName.test(x.segment)||x.segment.slice(0,8)!==H(x.timeline)||!x.baseId||!idPattern.test(x.baseId)||!x.baseId.startsWith('b-')||typeof x.point!=='string'||x.point!=='admasol_'+x.id.replaceAll('-','_'))fail('PITR_MARK_META');
 if(x.timeBoundary!==undefined&&x.timeBoundary!==committedBoundary)fail('PITR_MARK_META');
 lsn(x.lsn);runtime(x.runtime);return x;
}
export function chainFor(base,mark,cluster){
 baseMeta(base,cluster);markMeta(mark,cluster);
 if(mark.baseId!==base.id||mark.generation!==base.generation||mark.database!==base.database||mark.documentsConfigured!==base.documentsConfigured||mark.timeline!==base.timeline||mark.segmentSize!==base.segmentSize||mark.at<=base.finishedAt||lsn(mark.lsn)<=lsn(base.endLsn))fail('PITR_CHAIN_MISMATCH');
 const list=segments(base.timeline,base.segmentSize,base.startLsn,mark.lsn);
 if(list.at(-1)!==mark.segment)fail('PITR_WAL_RANGE');
 return list;
}
export function targetFor(base,mark,target){
 if(!iso(target)||target<=base.finishedAt||target>=mark.at)fail('PITR_TARGET_OUTSIDE_CANDIDATE_RANGE');
 return target;
}
// Full scan result is historical evidence, not a guarantee of an exact recoverable time.
export function evidenceMeta(x,cluster){
 if(!identity(x,'e',cluster)||!iso(x.checkedAt)||!iso(x.from)||!iso(x.to)||x.from>=x.to||!idPattern.test(x.baseId||'')||!idPattern.test(x.markId||'')||!safeDb(x.database)||!Number.isSafeInteger(x.generation)||x.generation<0||!Number.isSafeInteger(x.segments)||x.segments<1||typeof x.actualDrill!=='boolean'||x.actualDrill&&(!iso(x.target)||x.target<=x.from||x.target>=x.to))fail('PITR_EVIDENCE_META');
 return x;
}
