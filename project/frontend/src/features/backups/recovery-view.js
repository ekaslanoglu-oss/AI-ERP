// Pure presentation rules; the server remains authoritative for recovery.
export const recoverySteps=['Yedek kaynağı','Bütünlük kontrolü','Ayrı ortamda kurtarma','Kayıtları inceleme','ERP çalışma alanı'];
export const jobStatus={uploaded:'Yükleme bekliyor',running:'Kurtarma sürüyor / sonuç bekleniyor',restored:'Ayrı ortama geri yüklendi',failed:'Kurtarma başarısız'};
export const jobRunning=j=>j?.status==='running'||j?.preparation?.status==='preparing';
export function validRecoveryVerification(response,name){
 return response?.name===name&&Number.isSafeInteger(response.documents)&&response.documents>=0;
}
export function recoveryStep(job,requested,known){
 if(!known)return 2;
 if(job?.status==='restored'&&job.result)return requested===4?4:3;
 return 2;
}
export function jobMatches(job,pending){
 return job?.id===pending?.id&&job?.name===pending?.name&&job?.source===pending?.source;
}
export function historyRows(jobs,filter,search){
 const q=search.trim().toLocaleLowerCase('tr-TR');
 return jobs.filter(j=>(filter==='all'||(filter==='workspace'?Boolean(j.workspace?.running||j.preparation?.status==='prepared'):filter==='failed'?j.status==='failed'||j.preparation?.status==='failed':j.status===filter))&&(!q||[j.id,j.name,jobStatus[j.status]].some(s=>String(s??'').toLocaleLowerCase('tr-TR').includes(q))));
}
