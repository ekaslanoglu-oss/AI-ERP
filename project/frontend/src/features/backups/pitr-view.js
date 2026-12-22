const id=/^[bm]-\d{13}-[0-9a-f]{16}$/;
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function istanbulTarget(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(value))return null;
 const local=value.length===16?value+':00':value;
 const d=new Date(local+'+03:00');
 if(!Number.isFinite(d.getTime())||new Date(d.getTime()+3*3600000).toISOString().slice(0,19)!==local)return null;
 return d.toISOString();
}
export function drillCommand(candidate,value,port){
 const target=istanbulTarget(value),n=Number(port);
 if(!candidate||!id.test(candidate.baseId||'')||!candidate.baseId.startsWith('b-')||!id.test(candidate.markId||'')||!candidate.markId.startsWith('m-')||!iso(candidate.from)||!iso(candidate.to)||!target||target<=candidate.from||target>=candidate.to||!Number.isInteger(n)||n<1024||n>65535||[3000,5432,5173,55432,4174,4175,17643].includes(n))return null;
 return 'npm.cmd run pitr -- drill --base='+candidate.baseId+' --mark='+candidate.markId+' --target='+target+' --port='+n+' --confirm=AYRI_ORTAM_ONAY';
}
export function localForInput(value){if(!iso(value))return '';return new Date(Date.parse(value)+3*3600000).toISOString().slice(0,19);}
