// Doküman ve denetim dosyaları (K-130, K-131): yükleme, indirme, tarayıcıda açma.
import { api } from '../../lib/api.js';
export const FILE_ACCEPT='.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.dwg,.step,.stp';
const MB=1024*1024, DRAWING=['dwg','step','stp'], ALLOWED=FILE_ACCEPT.split(',').map(x=>x.slice(1));
const VIEW={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'};
export const canView=file=>Boolean(file&&VIEW[file.extension]);
// Göndermeden önce anlaşılır uyarı; asıl denetim backend'de. Sorun yoksa null.
export function fileProblem(file) {
 const extension=/\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
 if(!ALLOWED.includes(extension)) return 'Bu dosya türü yüklenemez. PDF, Word, Excel, JPG, PNG, DWG veya STEP seçin.';
 if(!file.size) return 'Dosya boş.';
 const limit=DRAWING.includes(extension)?100:25;
 return file.size>limit*MB?`Dosya çok büyük. Bu tür için sınır ${limit} MB.`:null;
}
export const fileSize=bytes=>bytes>=MB?(bytes/MB).toLocaleString('tr-TR',{maximumFractionDigits:1})+' MB':Math.max(1,Math.round(bytes/1024))+' KB';
// base: dosyanın bağlı olduğu kaynak ('documents' | 'audits').
export const uploadFile=async(file,base='documents')=>(await api(`/quality/${base}/files?name=`+encodeURIComponent(file.name),{method:'POST',file})).file;
const fetchFile=(id,base)=>api(`/quality/${base==='audits'?'audits/files':'documents/revisions'}/${encodeURIComponent(id)}/file`,{binary:true});
export async function downloadFile(revision,base) {
 const url=URL.createObjectURL(await fetchFile(revision.id,base)), link=document.createElement('a');
 link.href=url;link.download=revision.file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// Sekme tıklama anında açılır (açılır pencere engeline takılmasın), dosya gelince içine yüklenir.
export async function viewFile(revision,base) {
 const tab=window.open('','_blank');
 try {
  const url=URL.createObjectURL(new Blob([await fetchFile(revision.id,base)],{type:VIEW[revision.file.extension]}));
  if(tab) tab.location.href=url; else window.location.assign(url);
  setTimeout(()=>URL.revokeObjectURL(url),600000);
 } catch(e){tab?.close();throw e;}
}
