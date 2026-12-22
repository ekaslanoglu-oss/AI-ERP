import {useEffect,useRef,useState} from 'react';
import {api} from '../../lib/api.js';
import {dateLabel,sizeLabel} from './backup-view.js';
import {Information,Tone,CenterIcon} from './center-ui.jsx';

const query=(row)=>new URLSearchParams({name:row.name,sha256:row.sha256}).toString();
const limit=64*1024*1024;
const isRow=r=>typeof r?.name==='string'&&Number.isSafeInteger(r.bytes)&&r.bytes>=0&&/^[a-f0-9]{64}$/.test(r.sha256||'');
const action='bc-action';
// Render trusted-format bytes only. PDF.js rasterizes pages; no embedded document
// scripts/links, HTML, SVG or external URLs are executed. Blob URLs are revoked.
function SafePreview({blob,name,onClose}){
 const canvas=useRef(null),[pdf,setPdf]=useState(null),[page,setPage]=useState(1),[total,setTotal]=useState(0),[url,setUrl]=useState(''),[error,setError]=useState(''),[working,setWorking]=useState(true);
 useEffect(()=>{
  let live=true,job,objectUrl='';
  async function init(){
   try{
    const bytes=new Uint8Array(await blob.arrayBuffer());const header=new TextDecoder('ascii').decode(bytes.slice(0,12));
    if(!live)return;
    if(header.startsWith('%PDF-')){
     const pdfjs=await import('pdfjs-dist');const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
     if(!live)return;pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
     job=pdfjs.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,stopAtErrors:true,disableAutoFetch:true});
     const doc=await job.promise;if(live){setPdf(doc);setTotal(doc.numPages);}
    }else{
     const mime=bytes[0]===137&&header.slice(1,4)==='PNG'?'image/png':bytes[0]===255&&bytes[1]===216?'image/jpeg':header.startsWith('RIFF')&&header.slice(8,12)==='WEBP'?'image/webp':null;
     if(!mime)throw Error('Bu dosya biçiminin güvenli görsel önizlemesi desteklenmiyor. Dosyayı indirebilirsiniz.');
     objectUrl=URL.createObjectURL(new Blob([bytes],{type:mime}));if(live){setUrl(objectUrl);setWorking(false);}
    }
   }catch(e){if(live){setError(e.message||'Önizleme açılamadı.');setWorking(false);}}
  }
  void init();return()=>{live=false;if(objectUrl)URL.revokeObjectURL(objectUrl);job?.destroy().catch(()=>{});};
 },[blob]);
 useEffect(()=>{
  if(!pdf)return;let live=true,task;setWorking(true);setError('');
  async function draw(){try{
   const p=await pdf.getPage(page);if(!live||!canvas.current)return;
   const unit=p.getViewport({scale:1});const scale=Math.min(1.8,1200/Math.max(unit.width,unit.height));const viewport=p.getViewport({scale});
   if(!Number.isFinite(viewport.width)||viewport.width<1||viewport.height<1)throw Error('Sayfa boyutu geçersiz.');
   const c=canvas.current;c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);
   task=p.render({canvas:c,canvasContext:c.getContext('2d'),viewport});await task.promise;
   if(live)setWorking(false);
  }catch{if(live){setError('PDF sayfası güvenli biçimde görüntülenemedi.');setWorking(false);}}}
  void draw();return()=>{live=false;task?.cancel();};
 },[pdf,page]);
 return <section className="bc-guide-box bc-stack" aria-label="Belge önizleme"><div className="bc-section-heading"><h5 className="font-semibold break-all">{name}</h5><button type="button" className={action} onClick={onClose}>Kapat</button></div>
 {working&&<p role="status" className="bc-muted text-sm">Belge hazırlanıyor…</p>}{error&&<p role="alert" className="bc-feedback" data-tone="warn">{error}</p>}
 {pdf&&<><div className="bc-toolbar"><button type="button" className={action} disabled={working||page<=1} onClick={()=>setPage(p=>p-1)}>Önceki</button><span>Sayfa {page}/{total}</span><button type="button" className={action} disabled={working||page>=total} onClick={()=>setPage(p=>p+1)}>Sonraki</button></div><canvas ref={canvas} className="bc-document-canvas" aria-label={'PDF sayfa '+page}/></>}
 {url&&<img className="bc-document-image" src={url} alt={name}/>}
 </section>;
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name.split('/').at(-1);a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function DocumentBrowser({listPath,filePath,initial=[],initialTotal=0,locked=false,versionLabel='',onPick,onSessionExpired}){
 const [rows,setRows]=useState(initial.filter(isRow)),[total,setTotal]=useState(initialTotal),[page,setPage]=useState(0),[q,setQ]=useState(''),[applied,setApplied]=useState(''),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[view,setView]=useState(null);
 const inflight=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function run(fn){if(locked||inflight.current)return;inflight.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(alive.current){if(e.status===401)onSessionExpired?.();else setError(e.message||'Belge işlemi tamamlanamadı.');}}finally{inflight.current=false;if(alive.current)setBusy(false);}}
 async function search(nextPage=0,term=q){await run(async()=>{
  const data=await api(listPath+(listPath.includes('?')?'&':'?')+new URLSearchParams({q:term,page:String(nextPage),limit:'50'}),{noRetry:true});
  if(!Array.isArray(data?.items)||!data.items.every(isRow)||!Number.isSafeInteger(data.total)||data.total<0)throw Error('Belge listesi doğrulanamadı.');
  if(alive.current){setRows(data.items);setTotal(data.total);setPage(nextPage);setApplied(term);setLoaded(true);setView(null);}
 });}
 async function file(row,mode){await run(async()=>{
  if(!isRow(row)||row.bytes>limit)throw Error('Belge boyutu güvenli arayüz sınırını aşıyor. IT sorumlusuna başvurun.');
  const blob=await api(filePath+'?'+query(row),{binary:true,noRetry:true});
  if(!(blob instanceof Blob)||blob.size!==row.bytes)throw Error('Dosya boyutu doğrulanamadı.');
  // Verify downloaded bytes even if a proxy supplied a different blob.
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==row.sha256)throw Error('Belgenin SHA-256 özeti eşleşmedi.');
  if(alive.current){if(mode==='download')download(blob,row.name);else setView({blob,name:row.name});}
 });}
 return <div className="bc-stack">
  <form className="bc-toolbar" onSubmit={e=>{e.preventDefault();search();}}><label className="bc-label bc-grow">Dosya adına göre ara<input className="field" type="search" maxLength={200} value={q} onChange={e=>setQ(e.target.value)} placeholder="Teknik resim, kalite raporu…"/></label><button type="submit" className={action+' bc-primary'} disabled={locked||busy}>{busy?'İşleniyor…':'Belgeleri ara'}</button></form>
  <p className="bc-muted text-xs">{loaded?total+' eşleşen belge':initialTotal?initialTotal+' belge · ilk gözlem listesi':'Doğrulanmış belge listesini almak için arama yapın.'} · Aktif dosya değiştirilmez. PDF, PNG, JPEG ve WebP önizleme; tek dosya için 64 MiB sınır.</p>
  {error&&<p role="alert" className="bc-feedback" data-tone="bad">{error}</p>}
  {rows.length?rows.map(r=><details className="bc-preview-record" key={r.name}><summary><span className="bc-doc-title"><span className="bc-doc-icon"><CenterIcon name="orders" size={19}/></span><span className="break-all">{r.name}</span></span><strong>{sizeLabel(r.bytes)}</strong></summary><p className="bc-muted break-all text-xs">SHA-256: {r.sha256}</p><div className="bc-toolbar"><button type="button" className={action} disabled={locked||busy||r.bytes>limit} onClick={()=>file(r,'preview')}>Önizle</button><button type="button" className={action} disabled={locked||busy||r.bytes>limit} onClick={()=>file(r,'download')}>Güvenli kopyayı indir</button>{onPick&&<button type="button" className={action} disabled={locked||busy} onClick={()=>onPick({...r,versionLabel})}>Karşılaştırmaya ekle</button>}</div></details>):<p className="bc-muted text-sm">{loaded?'Eşleşen belge yok.':'Henüz belge listesi alınmadı.'}</p>}
  {loaded&&total>50&&<div className="bc-toolbar"><button type="button" className={action} disabled={locked||busy||page<1} onClick={()=>search(page-1,applied)}>Önceki</button><span>Sayfa {page+1}/{Math.ceil(total/50)}</span><button type="button" className={action} disabled={locked||busy||(page+1)*50>=total} onClick={()=>search(page+1,applied)}>Sonraki</button></div>}
  {view&&<SafePreview key={view.name} blob={view.blob} name={view.name} onClose={()=>setView(null)}/>}
 </div>;
}
export function SnapshotBrowser({locked,onSessionExpired}){
 const [versions,setVersions]=useState(null),[versionPage,setVersionPage]=useState(0),[versionTotal,setVersionTotal]=useState(0),[history,setHistory]=useState(null),[term,setTerm]=useState(''),[historyTerm,setHistoryTerm]=useState(''),[chosen,setChosen]=useState(null),[selected,setSelected]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[compare,setCompare]=useState([]);
 async function list(page=0){if(busy||locked)return;setBusy(true);setError('');setSelected('');setChosen(null);try{
  const data=await api('/backups/recovery/documents/snapshots?page='+page,{noRetry:true});if(!Array.isArray(data?.items))throw Error('Sürüm listesi doğrulanamadı.');
  setVersions(data.items);setVersionPage(page);setVersionTotal(data.total??data.items.length);
 }catch(e){if(e.status===401)onSessionExpired?.();else setError(e.message||'Geçmiş sürümler alınamadı.');}finally{setBusy(false);}}
 async function searchHistory(page=0,q=term){if(busy||locked||!q.trim())return;setBusy(true);setError('');setHistory(null);try{
  const data=await api('/backups/recovery/documents/snapshots/history?'+new URLSearchParams({q,page:String(page)}),{noRetry:true});
  if(!Array.isArray(data?.items)||!Number.isSafeInteger(data.total)||!data.items.every(x=>x.snapshot?.id&&Array.isArray(x.items)&&x.items.every(isRow)))throw Error('Belge geçmişi doğrulanamadı.');
  setHistory(data);setHistoryTerm(q);
 }catch(e){if(e.status===401)onSessionExpired?.();else setError(e.message||'Belge geçmişi alınamadı.');}finally{setBusy(false);}}
 const snapshot=chosen||versions?.find(v=>v.id===selected);
 const base='/backups/recovery/documents/snapshots/'+encodeURIComponent(selected);
 return <section className="bc-guide-box bc-stack"><div className="bc-section-heading"><div><h4 className="font-semibold text-lg">Geçmiş belge arşivleri</h4><p className="bc-muted text-sm">İki yerel depoda eşleşen şifreli gözlemler. Uzakta taşınmış arşivler IT prosedüründe kalır.</p></div><button type="button" className={action} disabled={locked||busy} onClick={()=>list(0)}>{busy?'Yükleniyor…':'Sürümleri listele'}</button></div>
 {error&&<p role="alert" className="bc-feedback" data-tone="warn">{error}</p>}{versions&&!versions.length&&<Information title="Kayıtlı sürüm yok">Belge gözlemleri etkinleştirildikten sonra planlı görev tarafından oluşturulur.</Information>}
 {!!versions?.length&&<label className="bc-label">Gözlem tarihi<select className="field" value={selected} onChange={e=>{setChosen(null);setSelected(e.target.value);}} disabled={locked||busy}><option value="">Bir sürüm seçin</option>{versions.map(v=><option key={v.id} value={v.id}>{dateLabel(v.to)} · {v.files} belge · Nesil {v.generation}</option>)}</select></label>}
 {versionTotal>25&&<div className="bc-toolbar"><button type="button" className={action} disabled={locked||busy||versionPage===0} onClick={()=>list(versionPage-1)}>Önceki sürümler</button><span>{versionPage+1}/{Math.ceil(versionTotal/25)}</span><button type="button" className={action} disabled={locked||busy||(versionPage+1)*25>=versionTotal} onClick={()=>list(versionPage+1)}>Sonraki sürümler</button></div>}
 <form className="bc-toolbar" onSubmit={e=>{e.preventDefault();searchHistory();}}><label className="bc-label bc-grow">Dosya bazında geçmiş ara<input className="field" type="search" value={term} maxLength={200} onChange={e=>setTerm(e.target.value)} placeholder="Dosya adı veya uzantısı"/></label><button className={action} disabled={locked||busy||!term.trim()} type="submit">Geçmişi ara</button></form>
 {history&&<div className="bc-stack"><p className="bc-muted text-xs">Her istekte en çok üç gözlem doğrulanır; gözlem başına ilk 50 eşleşme gösterilir. Diğer gözlemler için sayfayı değiştirin.</p>{history.items.map(h=><details className="bc-preview-record" key={h.snapshot.id}><summary><span>{dateLabel(h.snapshot.to)}</span><strong>{h.total} eşleşme</strong></summary>{h.items.map(r=><div key={r.name} className="bc-toolbar"><span className="bc-grow break-all">{r.name}</span><button type="button" className={action} disabled={locked||busy} onClick={()=>{setSelected(h.snapshot.id);setChosen(h.snapshot);}}>Sürümü aç</button><button type="button" className={action} disabled={locked||busy} onClick={()=>{const row={...r,versionLabel:dateLabel(h.snapshot.to)+' · '+h.snapshot.id};setCompare(prev=>[...prev.filter(x=>x.versionLabel!==row.versionLabel||x.name!==row.name),row].slice(-2));}}>Karşılaştır</button></div>)}</details>)}{!history.items.length&&<p>Gözlem yok.</p>}<div className="bc-toolbar"><button type="button" className={action} disabled={locked||busy||history.page===0} onClick={()=>searchHistory(history.page-1,historyTerm)}>Önceki</button><span>{history.total?history.page+1:0}/{Math.ceil(history.total/3)} gözlem sayfası</span><button type="button" className={action} disabled={locked||busy||(history.page+1)*3>=history.total} onClick={()=>searchHistory(history.page+1,historyTerm)}>Sonraki</button></div></div>}
 {snapshot&&<DocumentBrowser key={selected} listPath={base} filePath={base+'/file'} locked={locked} versionLabel={dateLabel(snapshot.to)+' · '+snapshot.id} onPick={row=>setCompare(prev=>[...prev.filter(x=>x.versionLabel!==row.versionLabel||x.name!==row.name),row].slice(-2))} onSessionExpired={onSessionExpired}/>}
 {compare.length>0&&<div className="bc-guide-box bc-stack"><div className="bc-section-heading"><h5 className="font-semibold">Belge sürümü karşılaştırması</h5><button type="button" className={action} onClick={()=>setCompare([])}>Temizle</button></div><div className="bc-guide-grid">{compare.map(r=><div className="bc-guide-box bc-doc-version" key={r.versionLabel+r.name}><p className="text-sm break-all font-semibold">{r.name}</p><p className="bc-muted text-xs break-all">{r.versionLabel}</p><p>{sizeLabel(r.bytes)}</p><p className="bc-muted text-xs break-all">{r.sha256}</p></div>)}</div>{compare.length===2?<Tone tone={compare[0].sha256===compare[1].sha256?'ok':'warn'}>{compare[0].sha256===compare[1].sha256?'Dosya içerikleri aynı':'Dosya içerikleri farklı'}</Tone>:<p className="bc-muted text-sm">Başka bir gözlem seçip karşılaştırmaya ikinci belgeyi ekleyin.</p>}<p className="bc-muted text-xs">Hash ve boyut karşılaştırmasıdır; çizim revizyonu veya görsel fark analizi değildir.</p></div>}
 </section>;
}
