// Presentation and action eligibility; backend remains the authority.
import {archiveIdentity,validArchiveName,validDay} from './archive-view.js';
export const wizardLabels=['Yedek seç','Bütünlüğü doğrula','Ayrı ortamda kurtar','Kayıtları incele','Çalışma alanı'];
export function sourceIdentity(mode,item,staged){
 return mode==='server'?archiveIdentity(item):staged?.status==='uploaded'&&validArchiveName(staged.name)&&staged.id?JSON.stringify([staged.id,staged.name]):null;
}
export function verifiedSource(checked,identity){return Boolean(identity&&checked?.identity===identity);}
export function jobTone(job){
 if(job?.status==='failed'||job?.preparation?.status==='failed')return 'bad';
 if(job?.status==='restored'&&job.result)return 'ok';
 return 'neutral';
}
export function jobLabel(job){
 if(job?.workspace?.running)return 'Çalışma alanı açık';
 if(job?.preparation?.status==='preparing')return 'Çalışma kopyası hazırlanıyor';
 if(job?.preparation?.status==='prepared')return 'Çalışma kopyası hazır';
 if(job?.preparation?.status==='failed')return 'Çalışma kopyası hazırlanamadı';
 return {uploading:'Yarım kalan dosya yüklemesi',uploaded:'Yüklenen dosya bekliyor',running:'Kurtarma sonucu bekleniyor',restored:'Ayrı ortamda kurtarıldı',failed:'Kurtarma başarısız'}[job?.status]||'Durum doğrulanamadı';
}
export function transitionEligible(job,activation,locked){
 return !locked&&activation?.enabled===true&&activation.phase==='ready'&&job?.status==='restored'&&job?.result?.unknownMigrations===0&&!job.workspace?.running&&job.preparation?.status!=='preparing';
}
export function toTurkishDay(value){return validDay(value)?value.split('-').reverse().join('.'):value||'';}
export function fromTurkishDay(value){
 const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
 if(!match)return value;
 const day=[match[3],match[2],match[1]].join('-');
 return validDay(day)?day:value;
}
export function timelineModel(candidate,checked,target){
 const valid=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
 if(!valid(candidate?.from)||!valid(candidate?.to)||Date.parse(candidate.from)>=Date.parse(candidate.to))return null;
 const start=Date.parse(candidate.from),end=Date.parse(candidate.to);
 const position=v=>valid(v)&&Date.parse(v)>start&&Date.parse(v)<end?(Date.parse(v)-start)/(end-start)*100:null;
 const proof=checked?.drill===true&&valid(checked.from)&&valid(checked.to)&&valid(checked.at)&&valid(checked.target)&&Date.parse(checked.target)>Date.parse(checked.from)&&Date.parse(checked.target)<Date.parse(checked.to)?checked.target:null;
 return {start:candidate.from,end:candidate.to,proof,proofPosition:position(proof),targetPosition:position(target)};
}
