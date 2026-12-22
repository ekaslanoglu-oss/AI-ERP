'use strict';
const $=id=>document.getElementById(id);
let token='',ready=null,stage=null,pending=null,verified=null,locked=false,running=false;
const codeText={ACCESS_DENIED:'Erişim kodu geçersiz.',RECOVERY_BUSY:'Başka bir kurtarma işlemi devam ediyor.',RECOVERY_ISOLATION_REQUIRED:'Bağımsız küme doğrulanamadı.',RECOVERY_UPLOAD_LIMIT:'Dosya boyutu sınırı aşıldı.',RECOVERY_UPLOAD_QUOTA:'Bekleyen dosya sınırı doldu; geçmişten kaldırın.',RECOVERY_FAILED:'İşlem doğrulanamadı. Geçmişi ve kurtarma kayıtlarını inceleyin.'};
async function api(path,{method='GET',body,raw=false}={}){
 const r=await fetch('/api'+path,{method,headers:{'X-Recovery-Token':token,...(body?{'Content-Type':raw?'application/octet-stream':'application/json'}:{})},body:body?(raw?body:JSON.stringify(body)):undefined,cache:'no-store'});
 if(r.status===204)return null;const data=await r.json();if(!r.ok)throw Error(codeText[data.error]||'İşlem başarısız: '+(data.error||'Bilinmiyor'));return data;
}
function clear(){stage=null;pending=null;verified=null;$('verified').hidden=true;$('confirm').checked=false;$('start').disabled=true;}
function controls(){for(const id of ['backup','file','original','verify','connect'])$(id).disabled=locked||(running&&id!=='connect');$('start').disabled=locked||running||!verified||!$('confirm').checked;}
async function action(fn){if(locked)return;locked=true;controls();$('error').textContent='';try{await fn();}catch(e){$('error').textContent=e.message;}finally{locked=false;controls();}}
function p(parent,text){const el=document.createElement('p');el.textContent=text;parent.append(el);return el;}
async function history(){const {jobs}=await api('/jobs');running=jobs.some(j=>j.status==='running'||j.preparation?.status==='preparing');$('jobs').replaceChildren();
 for(const j of jobs){const box=document.createElement('article');box.className='job';p(box,({running:'Kurtarma sürüyor / sonuç bekleniyor',uploaded:'Yükleme bekliyor',restored:'Ayrı ortama geri yüklendi',failed:'Başarısız'})[j.status]||'Durum bilinmiyor');p(box,j.name+' · '+new Date(j.updatedAt).toLocaleString('tr-TR'));
  if(j.status==='uploaded'){const use=document.createElement('button');use.textContent='Bu dosyayı seç';use.disabled=running;use.onclick=()=>{clear();stage=j;pending=j.id;$('file').value='';$('backup').value='';$('original').value=j.name;};box.append(use);const del=document.createElement('button');del.textContent='Bekleyen yüklemeyi kaldır';del.disabled=running;del.onclick=()=>action(async()=>{if(confirm('Bekleyen yükleme kaldırılsın mı?')){await api('/jobs/'+j.id+'/upload',{method:'DELETE'});if(stage?.id===j.id)clear();await history();}});box.append(del);}
  if(j.status==='restored'&&j.result){p(box,'Hedef: '+j.result.target);p(box,j.result.tables+' tablo · '+j.result.documents+' belge · '+j.result.migrationCount+' migration');p(box,j.result.compatible?'Migration listesi eşleşiyor.':'Sürüm farkı var; uzman kontrolü gerekli.');p(box,'Canlı ERP değiştirilmedi.');workspaceControls(box,j);}
  if(j.status==='failed')p(box,codeText[j.error]||'Kurtarma tamamlanamadı.');$('jobs').append(box);
 }if(!jobs.length)p($('jobs'),'Henüz kurtarma kaydı yok.');controls();}
function workspaceControls(box,j){
 const button=(label,fn,disabled=false)=>{const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=()=>action(fn);box.append(b);};
 button('Kurtarılan verileri incele',async()=>{const r=await api('/jobs/'+j.id+'/preview');const detail=document.createElement('div');for(const s of r.sections){const d=document.createElement('details'),summary=document.createElement('summary');summary.textContent=s.label+' · '+(s.available?s.count:'Yedekte yok');d.append(summary);for(const row of s.rows)p(d,[row.code,row.title,row.status].join(' · '));detail.append(d);}p(detail,'Harici dosya sayısı: '+r.documentCount);for(const f of r.documents)p(detail,f.name+' · SHA-256: '+f.sha256);box.append(detail);},running);
 const prep=j.preparation;
 if(prep?.status==='preparing')p(box,'Çalışma kopyası hazırlanıyor.');
 else if(prep?.status==='prepared'){
  p(box,'Çalışma kopyası hazır: '+prep.target+' · '+prep.migrationCount+' migration.');
  if(j.workspace?.running){const a=document.createElement('a');a.href=j.workspace.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Kurtarılan ERP’yi aç';box.append(a);button('Çalışma alanını kapat',async()=>{if(confirm('Ayrı çalışma alanı kapatılsın mı?')){await api('/jobs/'+j.id+'/workspace/close',{method:'POST',body:{confirmed:true}});await history();}});}
  else button('Kurtarılan ERP’yi ayrı çalışma alanında aç',async()=>{if(confirm('Ayrı çalışma kopyası açılacak. E-posta ve otomatik teslimler kapalı. Aktif ERP değişmez.')){await api('/jobs/'+j.id+'/workspace/open',{method:'POST',body:{confirmed:true}});await history();}},running||!ready?.workspaceAvailable);
 }else{if(prep?.status==='failed')p(box,'Hazırlık başarısız: '+(prep.error||'Bilinmiyor'));button('Sürüm uyumunu sağla ve çalışma kopyası hazırla',async()=>{if(confirm('Sadece yeni çalışma kopyasına migration uygulanacak.')){await api('/jobs/'+j.id+'/prepare',{method:'POST',body:{confirmed:true}});await history();}},running||j.result.unknownMigrations!==0);}
 p(box,'Canlı sisteme geçiş ve verilerin otomatik birleştirilmesi bu araçta yapılmaz.');
}
$('connect').onclick=()=>action(async()=>{token=$('token').value;$('token').value='';ready=await api('/ready');const {items}=await api('/backups');$('backup').replaceChildren(new Option('Dosya seçin',''));for(const i of items)$('backup').add(new Option(i.name,i.name));$('health').textContent='Kurtarma kümesi doğrulandı.';$('workflow').hidden=false;$('history').hidden=false;await history();});
$('backup').onchange=()=>{clear();$('file').value='';$('original').value='';};
$('file').onchange=()=>{clear();$('backup').value='';$('original').value=$('file').files[0]?.name||'';};
$('original').oninput=()=>{clear();$('backup').value='';};
$('verify').onclick=()=>action(async()=>{verified=null;$('verified').hidden=true;const file=$('file').files[0],name=stage?.name||(file?$('original').value:$('backup').value),source=stage||file?'upload':'server';if(!name)throw Error('Yedek dosyasını seçin.');if(file&&!stage){if(file.size>ready.maxBytes)throw Error('Dosya boyutu sınırı aşıldı.');pending??=crypto.randomUUID();stage=await api('/jobs/'+pending+'/upload/'+encodeURIComponent(name),{method:'PUT',body:file,raw:true});}const result=await api('/verify',{method:'POST',body:{id:stage?.id,name,source}});verified={name,source};$('details').textContent='Arşiv doğrulandı · '+result.documents+' harici dosya. '+(result.metadata?'Doğrulanmış yedek başlangıcı: '+new Date(result.metadata.startedAt).toLocaleString('tr-TR')+' · Paket '+result.metadata.release+'. ':'Eski arşiv; oluşturulma tarihi doğrulanamıyor. ')+'Sürüm uyumu geri yükleme sonrası ölçülür.';$('confirm').checked=false;$('verified').hidden=false;await history();});
$('confirm').onchange=controls;
$('start').onclick=()=>action(async()=>{if(!verified||!$('confirm').checked)return;const id=stage?.id||(pending??=crypto.randomUUID());await api('/jobs',{method:'POST',body:{id,...verified,confirmed:true}});clear();$('file').value='';$('original').value='';await history();});
$('refresh').onclick=()=>action(history);
setInterval(()=>{if(token&&running&&!locked)history().catch(e=>{$('error').textContent=e.message;});},4000);
