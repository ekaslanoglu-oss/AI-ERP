import {useEffect,useRef,useState} from 'react';
import {api} from '../../lib/api.js';
import RecoveryWorkspace from './RecoveryWorkspace.jsx';
import ActiveRestore from './ActiveRestore.jsx';
import ManagedRollback from './ManagedRollback.jsx';
import {backupLabel,dateLabel,sizeLabel} from './backup-view.js';
import {validArchiveName} from './archive-view.js';
import {sourceIdentity,verifiedSource,jobTone,jobLabel,transitionEligible,wizardLabels} from './journey-view.js';
import {CenterIcon,Tone,Information} from './center-ui.jsx';
import {SystemGuide} from './BackupGuides.jsx';
import SystemComparison from './SystemComparison.jsx';

const secondary='bc-action',primary='bc-action bc-primary';
export default function RecoveryPanel({items,user,onSessionExpired,selected,onFinished,onObservation,section,go,storageLocked}){
 const allowed=user?.roles?.includes('system_admin')&&user?.permissions?.includes('backups.recovery.execute');
 const [ready,setReady]=useState(null),[activation,setActivation]=useState(null),[jobs,setJobs]=useState([]),[jobsKnown,setJobsKnown]=useState(false);
 const [mode,setMode]=useState('server'),[name,setName]=useState(''),[file,setFile]=useState(null),[original,setOriginal]=useState(''),[staged,setStaged]=useState(null),[verified,setVerified]=useState(null);
 const [password,setPassword]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[step,setStep]=useState(0),[jobId,setJobId]=useState(''),[systemId,setSystemId]=useState(''),[filter,setFilter]=useState('all');
 const [childBusy,setChildBusy]=useState(false),[refreshing,setRefreshing]=useState(false),[resume,setResume]=useState(null),[uploadProgress,setUploadProgress]=useState(null);
 const requestId=useRef(null),inFlight=useRef(false),live=useRef(true),expired=useRef(onSessionExpired),finished=useRef(onFinished),seenRunning=useRef(false),refreshRef=useRef(null);
 expired.current=onSessionExpired;finished.current=onFinished;
 const running=jobs.some(j=>j.status==='running'||j.preparation?.status==='preparing');
 const workspaceOpen=jobs.some(j=>j.workspace?.running);
 const recovery={activation,ready:ready?.ready===true,running,busy:busy||childBusy||refreshing,jobsKnown};
 useEffect(()=>{onObservation?.(allowed?recovery:null);},[allowed,activation,ready,running,busy,childBusy,refreshing,jobsKnown,onObservation]);
 function clearCheck(){setVerified(null);setConfirmed(false);setPassword('');}
 function fresh(){requestId.current=null;clearCheck();}
 function setSource(value){setResume(null);setUploadProgress(null);setMode(value);setName('');setFile(null);setOriginal('');setStaged(null);fresh();setStep(0);}
 function useServer(n){setSource('server');setName(n);}
 function useUpload(j){setSource('upload');if(j.status==='uploading')setResume(j);else setStaged(j);setOriginal(j.name);requestId.current=j.id;}
 function report(e){if(!live.current)return;if(e.status===401)expired.current?.();else setError(e.message||'İşlem tamamlanamadı.');}
 async function refresh(checkReady=false){
  if(refreshRef.current)await refreshRef.current;
  if(!live.current)return;
  setRefreshing(true);
  const task=(async()=>{
   if(checkReady){try{const r=await api('/backups/recovery/activation');if(live.current)setActivation(r);}catch(e){if(live.current)setActivation(null);report(e);}try{const r=await api('/backups/recovery/ready');if(live.current)setReady(r?.ready===true?r:null);}catch(e){if(live.current)setReady(null);report(e);}}
   try{const r=await api('/backups/recovery/jobs');if(!Array.isArray(r?.jobs))throw Error('Kurtarma listesi doğrulanamadı.');if(live.current){setJobs(r.jobs);setJobsKnown(true);const active=r.jobs.some(j=>j.status==='running'||j.preparation?.status==='preparing');if(seenRunning.current&&!active)finished.current?.();seenRunning.current=active;}}
   catch(e){if(live.current)setJobsKnown(false);report(e);}
  })();
  refreshRef.current=task;try{await task;}finally{if(refreshRef.current===task){refreshRef.current=null;if(live.current)setRefreshing(false);}}
 }
 useEffect(()=>{live.current=true;if(allowed)refresh(true);return()=>{live.current=false;};},[allowed]);
 useEffect(()=>{if(!allowed||!running)return;const timer=setInterval(()=>{if(!refreshRef.current&&!inFlight.current&&!childBusy)refresh();},4000);return()=>clearInterval(timer);},[allowed,running,childBusy]);
 useEffect(()=>{if(selected?.name&&!inFlight.current&&!childBusy){useServer(selected.name);setJobId('');}},[selected]);
 useEffect(()=>{if(section!=='recovery'){setPassword('');setConfirmed(false);}if(allowed&&['recovery','system'].includes(section)&&!refreshRef.current&&!inFlight.current&&!childBusy)refresh(true);},[section]);
 const activeName=mode==='server'?name:original,sourceItem=items.find(i=>i.name===name);
 const identity=sourceIdentity(mode,sourceItem,staged&&jobs.some(j=>j.id===staged.id&&j.status==='uploaded'&&j.name===staged.name)?staged:null);
 const verifiedCurrent=verifiedSource(verified,identity);
 const locked=busy||childBusy||running||refreshing||ready?.ready!==true||!jobsKnown||storageLocked;
 const sourceValid=mode==='server'?Boolean(identity):validArchiveName(original)&&Boolean(staged||file&&file.size>28&&file.size<=ready?.maxBytes&&(!resume||resume.bytes===file.size&&resume.name===original));
 const job=jobs.find(j=>j.id===jobId),systemJob=jobs.find(j=>j.id===systemId);
 useEffect(()=>{if(step===2&&job?.status==='restored'&&job.result)setStep(3);},[step,job?.status,job?.result]);
 async function action(fn){if(inFlight.current||childBusy)return;inFlight.current=true;setBusy(true);setError('');try{await fn();}catch(e){report(e);}finally{if(live.current)setBusy(false);inFlight.current=false;}}
 async function chunkedUpload(id){
  const prefix=new Uint8Array(await file.slice(0,65536).arrayBuffer()),suffix=new Uint8Array(await file.slice(Math.max(0,file.size-65536)).arrayBuffer()),sample=new Uint8Array(prefix.length+suffix.length);sample.set(prefix);sample.set(suffix,prefix.length);
  const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',sample)),x=>x.toString(16).padStart(2,'0')).join('');
  const base='/backups/recovery/jobs/'+id;
  let j=await api(base+'/upload-session',{method:'POST',body:{name:original,length:file.size,fingerprint},noRetry:true});
  function valid(v){return v?.id===id&&v.name===original&&v.bytes===file.size&&Number.isSafeInteger(v.received)&&v.received>=0&&v.received<=file.size&&['uploading','uploaded'].includes(v.status);}
  if(!valid(j))throw Error('Yükleme oturumu doğrulanamadı.');
  while(j.status==='uploading'){
   const offset=j.received;if(offset>=file.size)throw Error('Yükleme durumu tutarsız.');
   const end=Math.min(file.size,offset+ready.chunkBytes);
   setUploadProgress({received:offset,total:file.size});
   j=await api(base+'/upload-chunk/'+offset,{method:'PUT',body:file.slice(offset,end),raw:true,noRetry:true});
   if(!valid(j)||j.received!==end)throw Error('Parça sonucu belirsiz. Geçmişi yenileyin ve aynı dosyayı seçin.');
  }
  if(j.received!==file.size)throw Error('Yükleme tamamlanmadı.');
  setUploadProgress({received:file.size,total:file.size});setResume(null);return j;
 }
 async function verify(){if(locked||!sourceValid)return;await action(async()=>{
  clearCheck();let upload=staged;
  if(mode==='upload'&&!upload){
   const id=requestId.current??crypto.randomUUID();requestId.current=id;
   let j;try{j=(resume||ready.chunkBytes&&file.size>ready.chunkBytes)?await chunkedUpload(id):await api('/backups/recovery/jobs/'+id+'/upload/'+encodeURIComponent(original),{method:'PUT',body:file,raw:true,noRetry:true});}catch(e){await refresh();throw e;}
   if(j?.id!==id||j.name!==original||j.status!=='uploaded')throw Error('Yükleme sonucu doğrulanamadı. Geçmişi yenileyin.');
   upload=j;setStaged(j);await refresh();
  }
  const r=await api('/backups/recovery/verify',{method:'POST',body:{id:upload?.id,source:mode,name:activeName},noRetry:true});
  const key=sourceIdentity(mode,sourceItem,upload);
  if(!key||r?.name!==activeName||!Number.isSafeInteger(r.documents)||r.documents<0)throw Error('Arşiv doğrulama yanıtı seçilen dosyayla eşleşmedi.');
  if(live.current){setVerified({identity:key,documents:r.documents,metadata:r.metadata});setStep(2);}
 });}
 async function start(){if(locked||!verifiedCurrent||!confirmed||!password)return;await action(async()=>{
  const id=mode==='upload'?staged.id:(requestId.current??crypto.randomUUID());requestId.current=id;
  const body={id,source:mode,name:activeName,confirmed:true,password};setPassword('');setConfirmed(false);
  try{const j=await api('/backups/recovery/jobs',{method:'POST',body,noRetry:true});if(j?.id!==id||j.name!==activeName)throw Error('Kurtarma isteğinin sonucu doğrulanamadı. Geçmişi yenileyin.');
   setJobs(prev=>[j,...prev.filter(x=>x.id!==j.id)]);setJobId(j.id);setStaged(null);setFile(null);setOriginal('');fresh();
  }finally{await refresh();}
 });}
 async function discard(j){await action(async()=>{if(!window.confirm('Bekleyen yükleme kaldırılacak. Bilgisayarınızdaki ve ana yedek listesindeki dosyalar değişmez.'))return;
  try{await api('/backups/recovery/jobs/'+j.id+'/upload',{method:'DELETE',noRetry:true});if(staged?.id===j.id||resume?.id===j.id)setSource('upload');}finally{await refresh();}
 });}
 const openJob=j=>{setPassword('');setConfirmed(false);setJobId(j.id);setStep(j.status==='restored'&&j.result?3:2);};
 const refreshButton=<button type="button" className={secondary} disabled={busy||childBusy||refreshing} onClick={()=>action(()=>refresh(true))}><CenterIcon name="refresh"/>Durumu yenile</button>;
 if(section==='system')return <div className="bc-stack"><SystemGuide canRecover={allowed} recovery={recovery} go={go}/>{allowed&&<div className="bc-card bc-content-card">
  <div className="bc-section-heading"><h4 className="text-lg font-semibold">Yetkili sistem işlemleri</h4>{refreshButton}</div>
  {error&&<p role="alert" className="bc-feedback" data-tone="bad">{error}</p>}
  {(!jobsKnown||refreshing||!activation)&&<Information title="Güncel geçiş bilgisi bekleniyor" tone="warn">Güncel kurtarma ve sistem bilgileri doğrulanana kadar işlemler kapalıdır.</Information>}
  {workspaceOpen&&<Information title="Ayrı çalışma alanı açık" tone="warn">Geçişten önce ayrı ERP çalışma alanını kapatın.</Information>}
  <div className="bc-guide-grid"><article className="bc-guide-box"><h5 className="font-semibold">Yedeğe geçiş</h5><p className="bc-muted text-sm">Önce ayrı ortamda iş kayıtlarını ve belgeleri inceleyin. Ardından ilgili kurtarma kaydını seçin.</p>
  <label className="bc-label">Kurtarılan sistem<select className="field" value={systemId} disabled={busy||childBusy||refreshing} onChange={e=>setSystemId(e.target.value)}><option value="">Kurtarma kaydını seçin</option>{jobs.filter(j=>j.status==='restored'&&j.result).map(j=><option value={j.id} key={j.id}>{backupLabel(j.name)} · {dateLabel(j.result.metadata?.startedAt||j.updatedAt)} · {j.id.slice(0,8)}</option>)}</select></label>
  {systemJob?.result&&<><p className="text-sm">Kaynak: {dateLabel(systemJob.result.metadata?.pointInTime?.targetAt||systemJob.result.metadata?.startedAt)} · {systemJob.result.documents} belge</p><p className="bc-muted text-xs">Kurtarma kaydı: {systemJob.id}</p><SystemComparison key={systemJob.id+':'+activation?.generation} job={systemJob} locked={locked} onSessionExpired={onSessionExpired}/><ActiveRestore key={systemJob.id+':'+activation?.generation} job={systemJob} state={activation} locked={!transitionEligible(systemJob,activation,locked||workspaceOpen)} onSessionExpired={onSessionExpired} onBusy={setChildBusy}/></>}
  </article><article className="bc-guide-box"><h5 className="font-semibold">Önceki ERP’ye dönüş</h5><p className="bc-muted text-sm">Önceki sistem varsa kontrollü geri dönüş yapın. Aktif ve önceki ortamdaki kayıtlar birleştirilmez.</p>{activation?.previousDatabase?<ManagedRollback key={activation.generation} state={activation} locked={locked||workspaceOpen} onSessionExpired={onSessionExpired} onBusy={setChildBusy}/>:<Tone tone="warn">Korunan önceki sistem doğrulanamadı</Tone>}</article></div>
 </div>}</div>;
 if(section!=='recovery')return null;
 if(!allowed)return <Information title="Kurtarma yetkisi gerekli" tone="warn">Bu işlemler yalnız özel kurtarma iznine sahip sistem yöneticilerine açıktır.</Information>;
 return <div className="bc-recovery bc-stack">
  <div className="bc-section-heading"><div><h4 className="text-lg font-semibold">Yedekten veri kurtar</h4><p className="bc-muted text-sm">Ayrı ortamda güvenli inceleme</p></div>{refreshButton}</div>
  <div role="status" className="bc-feedback" data-tone={ready?.ready===true&&jobsKnown?'neutral':'warn'}>{ready?.ready===true&&jobsKnown?'Kurtarma ortamı ve geçmiş bilgisi doğrulandı.':'Kurtarma altyapısı veya geçmişi doğrulanamadı. İşlem başlatılamaz.'}</div>
  {error&&<p role="alert" className="bc-feedback" data-tone="bad">{error}</p>}
  <ol className="bc-recovery-steps" aria-label="Kurtarma adımları">{wizardLabels.map((label,i)=><li key={label} aria-current={i===step?'step':undefined} data-done={i<step?'true':undefined}><span>{i<step?"✓":i+1}</span>{label}</li>)}</ol>
  <div className="bc-flow-grid"><div className="bc-recovery-block bc-stack">
  {step===0&&<fieldset disabled={locked} className="bc-stack"><legend className="font-semibold">Yedeği seçin</legend>
   <div className="bc-guide-grid"><label className="bc-source-choice" data-selected={mode==='server'}><input type="radio" name="recovery-source" checked={mode==='server'} onChange={()=>setSource('server')}/><span><strong>Sunucudaki yedek</strong><small>Mevcut arşivden seçin.</small></span></label><label className="bc-source-choice" data-selected={mode==='upload'}><input type="radio" name="recovery-source" checked={mode==='upload'} onChange={()=>setSource('upload')}/><span><strong>Bilgisayarımdaki dosya</strong><small>İndirilen .erp arşivini kullanın.</small></span></label></div>
   {mode==='server'?<label className="bc-label">Yedek<select className="field" value={name} onChange={e=>{setName(e.target.value);fresh();}}><option value="">Yedek seçin</option>{items.filter(i=>validArchiveName(i.name)).map(i=><option key={i.name} value={i.name}>{backupLabel(i.name)} · {dateLabel(i.at)} · {sizeLabel(i.bytes)}</option>)}</select></label>:staged?<p className="bc-file-summary">Yüklendi: {staged.name}</p>:<><label className="bc-label">Şifreli dosya<input className="field" type="file" accept=".erp" onChange={e=>{const f=e.target.files?.[0]??null;setFile(f);if(resume){setOriginal(resume.name);clearCheck();requestId.current=resume.id;}else{setOriginal(f?.name??'');fresh();}}}/></label><label className="bc-label">Orijinal arşiv adı<input className="field" value={original} disabled={Boolean(resume)} onChange={e=>{setOriginal(e.target.value);fresh();}}/></label><p className="bc-muted text-xs">{resume?'Aynı orijinal dosyayı yeniden seçin. Sunucu kaydedilmiş konumdan devam eder.':'İndirmede ad değiştiyse asıl adı girin.'} Sınır: {sizeLabel(ready?.maxBytes)}. Ağ geçidi daha düşük sınır uygulayabilir.</p></>}
   <div><button type="button" className={primary} disabled={!sourceValid||locked} onClick={()=>{setJobId('');setStep(1);}}>Doğrulamaya devam et <CenterIcon name="arrow"/></button></div>
  </fieldset>}
  {step===1&&<><h5 className="font-semibold">Arşiv bütünlüğü</h5><p className="bc-file-summary">{activeName}</p><p className="bc-muted text-sm">Arşivin şifresi ve içeriği kontrol edilir. Veritabanının açılabilirliği ayrı kurtarma adımında sınanır.</p><div className="bc-toolbar"><button className={secondary} type="button" disabled={busy} onClick={()=>{clearCheck();setStep(0);}}>Yedeği değiştir</button><button className={primary} type="button" disabled={locked||!sourceValid} onClick={verify}>{busy?'Doğrulama sürüyor…':'Yedeği doğrula'}</button></div></>}
  {uploadProgress&&mode==='upload'&&step===1&&<div role="status" className="bc-guide-box"><progress aria-label="Arşiv yükleme ilerlemesi" max={uploadProgress.total} value={uploadProgress.received} className="bc-upload-progress w-full"/><p className="bc-muted text-sm">{sizeLabel(uploadProgress.received)} / {sizeLabel(uploadProgress.total)} · Tam dosya GCM doğrulaması ayrıca yapılır.</p></div>}
  {step===2&&(job?<><h5 className="font-semibold">Kurtarma durumu</h5><Tone tone={jobTone(job)}>{jobLabel(job)}</Tone><p className="bc-file-summary">{job.name}</p><p className="bc-muted text-sm">{job.status==='running'?'Sunucu işlemi yürütüyor. Bu ekrandan ayrılabilirsiniz; işlem sonucu beklenir.':job.status==='failed'?'Kurtarma tamamlanmadı. Canlı ERP hedeflenmedi. IT sorumlusuyla geçmişi inceleyin.':'Güncel kaydı kontrol edin.'}</p>{job.status==='failed'&&<button type="button" className={secondary} disabled={locked} onClick={()=>{setJobId('');setSource('server');}}>Yeni kurtarma seç</button>}</>:<form className="bc-stack" onSubmit={e=>{e.preventDefault();start();}}>
    <h5 className="font-semibold">Ayrı ortamda geri yükleme</h5>
    {verifiedCurrent?<><Tone tone="ok">Arşiv bütünlüğü doğrulandı</Tone><p className="text-sm">{verified.documents} harici dosya · {verified.metadata?.startedAt?dateLabel(verified.metadata.startedAt):'Arşiv başlangıç tarihi doğrulanamadı'} {verified.metadata?.release?'· Paket '+verified.metadata.release:''}</p>{verified.metadata?.pointInTime&&<Information title="PITR adayı" tone="warn">Hedef: {dateLabel(verified.metadata.pointInTime.targetAt)}. Belge zamanı otomatik eşleşmez.</Information>}
    <Information title="Aktif ERP değişmez">Ayrı ortamda kurtarma yapılır. Canlı ERP’ye geçiş ancak ayrı bir yönetici işlemi ile mümkündür.</Information>
    <label className="bc-check"><input type="checkbox" checked={confirmed} disabled={locked} onChange={e=>setConfirmed(e.target.checked)}/>Kurtarmanın ayrı ortama yapılacağını anladım.</label><label className="bc-label">ERP hesap parolanız<input type="password" autoComplete="current-password" maxLength={128} className="field" disabled={locked} value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <div className="bc-toolbar"><button type="button" className={secondary} disabled={busy} onClick={()=>{setPassword('');setConfirmed(false);setStep(1);}}>Doğrulamaya dön</button><button type="submit" className={primary} disabled={locked||!confirmed||!password}>Ayrı ortama geri yüklemeyi başlat</button></div></>:<><Information title="Yeniden doğrulama gerekli" tone="warn">Kaynak değişmiş veya sonuç geçersiz. Devam etmeden önce arşivi yeniden doğrulayın.</Information><button className={secondary} type="button" disabled={busy} onClick={()=>setStep(1)}>Doğrulamaya dön</button></>}
  </form>)}
  {step>=3&&(jobsKnown&&job?.status==='restored'&&job.result?<><div className="bc-section-heading"><h5 className="font-semibold">{step===3?'Kurtarılan kayıtları incele':'Ayrı ERP çalışma alanı'}</h5><Tone tone="ok">Ayrı ortam hazır</Tone></div><p className="bc-file-summary">{job.name}</p>
    <RecoveryWorkspace key={job.id} job={job} ready={ready} locked={locked&&!childBusy||busy||running||!jobsKnown||storageLocked} onRefresh={()=>refresh()} onSessionExpired={onSessionExpired} onBusy={setChildBusy} stage={step} setStage={setStep} onSystem={()=>{setSystemId(job.id);go('system');}}/>
  </>:<Information title="Kurtarma kaydı doğrulanamadı" tone="warn">Geçmişi yenileyin ve mevcut kaydı seçin.</Information>)}
  </div><aside className="bc-stack"><div className="bc-guide-box"><CenterIcon name="quality" size={26}/><h5 className="font-semibold">Aktif ERP korunur</h5><p className="bc-muted text-sm">Bu akışta şirketin güncel kayıtları üzerine yazılmaz. Sistem geçişi ayrı bölümde yetkili onay gerektirir.</p></div><div className="bc-guide-box"><h5 className="font-semibold">Seçilen kaynak</h5><p className="text-sm">{job?backupLabel(job.name):activeName?backupLabel(activeName):'Henüz yedek seçilmedi'}</p><p className="bc-muted text-xs">{job?dateLabel(job.updatedAt):sourceItem?dateLabel(sourceItem.at):mode==='upload'?'Yüklenen arşiv':'Sunucu arşivi'}</p>{activeName&&<p className="bc-file-summary">{activeName}</p>}</div></aside></div>
  <div className="bc-recovery-block bc-stack">
   <div className="bc-section-heading"><div><h5 className="font-semibold text-lg">Kurtarma geçmişi ve çalışma alanları</h5><p className="bc-muted text-xs">Hesabınıza ait son 30 kayıt. Sunucuda süren işlem tarayıcıdan ayrılınca kendiliğinden durmaz.</p></div><button className={secondary} type="button" disabled={locked} onClick={()=>{setJobId('');setSource('server');}}>Yeni kurtarma</button></div>
   <label className="bc-label">Duruma göre filtrele<select className="field" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tümü</option><option value="restored">Kurtarılanlar</option><option value="workspace">Çalışma alanı açık</option><option value="running">Devam edenler</option><option value="uploaded">Tam yüklenenler</option><option value="uploading">Yarım kalan yüklemeler</option><option value="failed">Başarısız</option></select></label>
   {!jobsKnown&&<p className="bc-feedback" data-tone="warn">Geçmiş güncel değil. İşlemler kapalıdır.</p>}
   {jobs.filter(j=>filter==='all'||(filter==='workspace'?j.workspace?.running:filter==='running'?j.status==='running'||j.preparation?.status==='preparing':j.status===filter)).map(j=><article key={j.id} className="bc-job-row" data-selected={jobId===j.id}><div><Tone tone={jobTone(j)}>{jobLabel(j)}</Tone><h6 className="font-semibold text-sm mt-2">{backupLabel(j.name)} · {dateLabel(j.updatedAt)}</h6><p className="bc-muted text-xs break-all">{j.name}</p></div><div className="bc-toolbar">{['uploaded','uploading'].includes(j.status)?<><button className={secondary} type="button" disabled={locked} onClick={()=>{setJobId('');useUpload(j);}}>{j.status==='uploading'?'Aynı dosyayla sürdür':'Dosyayla devam et'}</button><button className={secondary} type="button" disabled={locked} onClick={()=>discard(j)}>Yüklemeyi kaldır</button></>:<button className={secondary} type="button" disabled={!jobsKnown||busy||childBusy} onClick={()=>{openJob(j);document.getElementById('bc-title-recovery')?.scrollIntoView({block:'start'});}}>Kaydı aç</button>}</div></article>)}
   {!jobs.some(j=>filter==='all'||(filter==='workspace'?j.workspace?.running:filter==='running'?j.status==='running'||j.preparation?.status==='preparing':j.status===filter))&&<p className="bc-muted text-sm">{jobsKnown?'Bu durumda kurtarma kaydı yok.':'Geçmiş bekleniyor.'}</p>}
  </div>
 </div>;
}
