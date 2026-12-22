import {useEffect,useRef,useState} from 'react';
import {api} from '../../lib/api.js';
import RecoveryPanel from './RecoveryPanel.jsx';
import ProtectionPanel from './ProtectionPanel.jsx';
import PitrPanel from './PitrPanel.jsx';
import {Icon} from '../../shell/icons.jsx';
import BackupOverview from './BackupOverview.jsx';
import BackupArchive from './BackupArchive.jsx';
import {archiveActions,archiveIdentity,validArchiveName,archiveVerification,archiveFailure,pruneVerification} from './archive-view.js';
import {DocumentGuide,DisasterGuide} from './BackupGuides.jsx';
import CombinedHistory from './CombinedHistory.jsx';
import {centerSections,centerObservation,recoveryAllowed} from './center-view.js';
import {CenterHeading,CenterIcon,CenterSection,CenterLink,Information} from './center-ui.jsx';
import './backup-center.css';
import './backup-premium.css';
import {dateLabel,actorLabel,eventName,eventLabel,eventParts,groupEvents} from './backup-view.js';

const panel='bc-card bc-content-card';
const secondary='inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
const muted='text-sm text-slate-500';
const toneClass={ok:'bc-color-ok',warn:'bc-color-warn',bad:'bc-color-bad',neutral:'bc-muted'};
const pageSize=5;
const questions=[
 ['Yedekleme nedir?','Veritabanının şifreli bir kopyasının alınmasıdır. Belge klasörü yapılandırılmışsa içindeki harici dosyalar da arşive eklenir.'],
 ['Her gün elle yedek almam gerekiyor mu?','Hayır. Windows zamanlayıcısı çalışıyorsa planlanan saatten sonra günlük yedek oluşturulur. Haftanın ve ayın sonunda ilgili planlı tür kullanılır. İsterseniz ayrıca manuel yedek alabilirsiniz.'],
 ['Yedek alınırken ERP kullanılabilir mi?','Normal mantıksal yedekleme sırasında ERP kullanılabilir; geçici performans etkisi olabilir.'],
 ['Bilgisayar bozulursa verilerim kurtarılabilir mi?','Sağlam ve fiziksel olarak bağımsız bir yedek ile şifreleme anahtarı erişilebiliyorsa yetkili yönetici geri yükleme yapabilir. Aynı diskteki iki kopya disk arızasına karşı yeterli değildir.'],
 ['İndirdiğim yedeği neden açamıyorum?','.erp dosyası şifrelidir. Normal dosya gibi açılmaz; yetkili yönetici uygun anahtar ve kurtarma araçlarıyla geri yükler.'],
 ['Yanlışlıkla bir kayıt silersem ne olur?','Uygun fiziksel temel yedek ve kesintisiz WAL arşivleri varsa belirli bir noktaya ayrı bir PostgreSQL kümesinde dönülebilir. PITR kartında arşivleme ve doğrulama geçmişini inceleyebilirsiniz; belgeler ayrıca eşleştirilir.'],
 ['Bütünlük kontrolü ne işe yarar?','Şifreli arşivin doğrulanabilirliğini ve varsa harici dosya sayısını kontrol eder. Veritabanının gerçekten açılabildiğini doğrulamak için ayrı geri yükleme provası gerekir.'],
 ['Yedekleme başarısız olursa ne olur?','İşlem geçmişinde hata görünür. Bildirim ayarı ve e-posta sağlayıcısı çalışıyorsa sorumlu adrese uyarı gönderilir. Adresin tanımlı olması teslim edildiğini garanti etmez.'],
 ['Geri yüklemeyi kendim yapabilir miyim?','Özel kurtarma izniniz ve doğrulanmış kurtarma altyapısı varsa arayüzden ayrı bir ortama geri yükleme başlatabilirsiniz. Canlı sisteme geçiş ayrıca yönetilir.'],
 ['Otomatik eski yedek temizliği ne demek?','Etkinse süresi dolan planlı yerel yedekler saklama kuralları ve doğrulanmış ikinci ve uzak kopya koşullarıyla temizlenebilir. Manuel ve sürüm yedekleri bu otomatik temizliğe girmez. Kapalıysa otomatik yerel silme yapılmaz.'],
 ['Son otomatik kontrol ile son yedek neden farklı?','Zamanlayıcı mevcut günlük yedeği yeniden doğrulayabilir ve ikinci kopyayı kontrol edebilir. Bu durumda yeni dosya oluşturulmadan kontrol saati güncellenir.']
];
function Status({tone='neutral',children}){return <span className={'inline-flex items-center gap-1.5 text-xs font-semibold '+toneClass[tone]}><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current"/>{children}</span>;}
function Pager({page,count,onPage}){const max=Math.max(1,Math.ceil(count/pageSize));return count>pageSize?<div className="flex flex-wrap items-center justify-between gap-2 pt-3"><p className={muted}>{count} kayıt · Sayfa {page+1}/{max}</p><div className="flex gap-2"><button type="button" className={secondary} disabled={page===0} onClick={()=>onPage(page-1)}>Önceki</button><button type="button" className={secondary} disabled={page+1>=max} onClick={()=>onPage(page+1)}>Sonraki</button></div></div>:null;}
function EventDetails({group}){return <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer font-medium text-teal-800">Teknik kayıtlar ({group.entries.length})</summary><div className="mt-2 space-y-2 rounded-lg bg-stone-50 p-3">{group.entries.map((e,i)=><div key={i} className="break-all"><p>{dateLabel(e.at)} · {String(e.event??'—')}</p><p>İşlemi yapan: {String(e.actor??'—')} · Referans: {eventName(e)}</p></div>)}</div></details>;}

export default function BackupPage({onSessionExpired,user,section,setSection}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[stale,setStale]=useState(false);
 const [eventPage,setEventPage]=useState(0),[failedOnly,setFailedOnly]=useState(false),[eventSearch,setEventSearch]=useState(''),[eventType,setEventType]=useState('all'),[helpSearch,setHelpSearch]=useState('');
 const [archiveResults,setArchiveResults]=useState({}),[busyTarget,setBusyTarget]=useState('');
 const [recoverySelection,setRecoverySelection]=useState(null);
 const [pitr,setPitr]=useState(null),[pitrStale,setPitrStale]=useState(true);
 const canRecover=recoveryAllowed(user);
 const [recovery,setRecovery]=useState(null);
 const focusTarget=useRef(null);
 function focusSection(id){
  const heading=document.getElementById('bc-title-'+id);
  heading?.focus({preventScroll:true});
  // Sekme değişiminde başlık odaklanır; bölüm menüsü erişilebilir kalır.
  const nav=document.getElementById('bc-nav');
  if(nav){const r=nav.getBoundingClientRect();if(r.top<12||r.bottom>window.innerHeight-120)nav.scrollIntoView({block:'start'});}
 }
 function go(id){
  if(!centerSections.some(item=>item.id===id))return;
  if(id===section){focusSection(id);return;}
  if(!running.current){setNotice('');setError('');}
  focusTarget.current=id;setSection(id);
 }
 useEffect(()=>{if(focusTarget.current===section){focusTarget.current=null;focusSection(section);}},[section]);
 const pending=useRef(null),request=useRef(0),running=useRef(false);
 async function run(action='refresh',name=''){
  if(running.current)return;
  const item=data?.items?.find(i=>i.name===name);
  const locks=archiveActions({item,current:!stale&&data?.configured===true,actionBusy:!!busy,storageBusy:data?.busy||recovery?.busy||recovery?.running,recoveryBusy:recovery?.busy||recovery?.running,canRecover});
  if(action==='verify'&&!locks.verify||action==='download'&&!locks.download||action==='create'&&(stale||data?.configured!==true||data?.busy||recovery?.busy||recovery?.running))return;
  if(!['refresh','create','verify','download'].includes(action))return;
  running.current=true;const ticket=++request.current;
  setBusy(action);setBusyTarget(name);setError('');setNotice('');
  if(action==='verify')setArchiveResults(previous=>{const next={...previous};delete next[name];return next;});
  let succeeded=false,sessionExpired=false;
  try{
   if(action==='create'){
    pending.current??=crypto.randomUUID();
    const created=await api('/backups',{method:'POST',body:{},idempotencyKey:pending.current});
    if(!validArchiveName(created?.name))throw Error('Yedekleme sonucu doğrulanamadı. Aynı isteği tekrar denemeden önce arşiv ve geçmişi kontrol edin.');
    pending.current=null;succeeded=true;
    if(ticket===request.current)setNotice('Yedek oluşturma isteği başarıyla tamamlandı. Şifreli arşiv kontrol edildi.');
   }else if(action==='verify'){
    const result=await api('/backups/'+name+'/verify',{method:'POST',body:{}});
    const checked=archiveVerification(item,result,new Date().toISOString());
    if(!checked)throw new Error('Arşiv doğrulama yanıtı seçili dosyayla eşleşmedi; başarı doğrulanamadı.');
    succeeded=true;
    if(ticket===request.current){setArchiveResults(previous=>({...previous,[name]:checked}));setNotice('Seçilen arşivin bütünlük kontrolü başarılı. Harici dosya: '+checked.documents+'. Geri yükleme ayrı sınanır.');}
   }else if(action==='download'){
    const blob=await api('/backups/'+name+'/download',{binary:true});
    if(ticket!==request.current)return;
    const link=document.createElement('a');const url=URL.createObjectURL(blob);
    link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    succeeded=true;setNotice('Şifreli yedek tarayıcının indirme işlemine iletildi.');
   }
  }catch(e){
   if(ticket!==request.current)return;
   if(e.status===401){sessionExpired=true;onSessionExpired();return;}
   if(action==='verify'){const result=archiveFailure(item,new Date().toISOString());if(result)setArchiveResults(previous=>({...previous,[name]:result}));}
   setError(e.message||'İşlem tamamlanamadı.');
  }finally{
   // Hatalı işlemlerde de olay geçmişini yenile. POST tekrarını otomatik yapma.
   if(ticket===request.current&&!sessionExpired){
    if(canRecover){setPitrStale(true);void api('/backups/pitr/status').then(next=>{if(ticket===request.current){setPitr(next);setPitrStale(false);}}).catch(()=>{if(ticket===request.current){setPitr(null);setPitrStale(true);}});}
    try{const next=await api('/backups');if(ticket===request.current){
     setData(next);setStale(false);setArchiveResults(previous=>next.configured===true?pruneVerification(next.items,previous):{});
     if(action==='verify'&&succeeded&&(next.configured!==true||archiveIdentity(next.items?.find(i=>i.name===name))!==archiveIdentity(item))){
      setNotice('');setError('Kontrol yanıtı alındı ancak dosyanın güncel envanteri değişti. Yeniden doğrulamadan sonucu kullanmayın.');
     }
    }}
    catch(e){if(ticket===request.current){setStale(true);setArchiveResults({});if(action==='verify')setNotice('');if(e.status===401)onSessionExpired();else setError(previous=>previous||((succeeded?'İşlem tamamlandı ancak ':'')+(e.message||'Güncel durum alınamadı.')));}}
    finally{if(ticket===request.current){running.current=false;setBusy('');setBusyTarget('');}}
   }else if(ticket===request.current){running.current=false;setBusy('');setBusyTarget('');}
  }
 }
 useEffect(()=>{run();return ()=>{request.current++;running.current=false;};},[]);
 async function copyName(name){
  try{await navigator.clipboard.writeText(name);setError('');setNotice('Teknik dosya adı kopyalandı.');}
  catch{setError('Dosya adı kopyalanamadı. Ayrıntılardaki metni seçip kopyalayabilirsiniz.');}
 }
 const items=data?.items??[];


 const groups=groupEvents(data?.events??[]).filter(g=>(!failedOnly||g.hasFailure)&&(eventType==='all'||eventParts(g.terminal).op===eventType)&&[eventLabel(g.terminal),dateLabel(g.terminal.at),actorLabel(g.terminal.actor,user),eventName(g.terminal)].join(' ').toLocaleLowerCase('tr-TR').includes(eventSearch.toLocaleLowerCase('tr-TR').trim())),currentEventPage=Math.min(eventPage,Math.max(0,Math.ceil(groups.length/pageSize)-1));
 const lastRestore=(data?.events??[]).find(e=>e.event==='restore.ok');
 const actionBusy=Boolean(busy),blocked=actionBusy||stale||Boolean(data?.busy||recovery?.busy||recovery?.running);
 const observation=centerObservation({data,stale,refreshing:busy==='refresh',pitr,pitrStale,allowed:canRecover,recovery});
 function selectArchive(name){
  const item=items.find(i=>i.name===name);
  const locks=archiveActions({item,current:!stale&&data?.configured===true,actionBusy:!!busy||running.current,storageBusy:data?.busy||recovery?.busy||recovery?.running,recoveryBusy:recovery?.busy||recovery?.running,canRecover});
  if(!locks.recover)return;
  setRecoverySelection({name});go('recovery');
 }
 return <section aria-label="Yedekleme ve veri güvenliği" className="backup-center text-slate-900">
  <header className="bc-card bc-header">
   <div className="bc-header-line"><div className="bc-identity"><div className="bc-identity-mark"><CenterIcon name="quality" size={34}/></div><div className="min-w-0"><h2 className="font-display bc-header-title">Veri güvenliği merkezi</h2><p className="bc-muted mt-1 text-sm">Yedekleri takip edin, verileri inceleyin ve güvenli kurtarmayı yönetin.</p></div></div>
    <div className="bc-header-actions"><button type="button" className="bc-action" disabled={actionBusy} onClick={()=>run()}><CenterIcon name="refresh"/>Yenile</button><button type="button" className="bc-action bc-primary" disabled={!data||blocked||data.configured!==true} onClick={()=>run('create')}><CenterIcon name="plus"/>{pending.current?'Aynı yedekleme isteğini tekrar dene':'Şimdi yedek al'}</button></div>
   </div>
   {busy&&<p role="status" className="bc-feedback">{{refresh:'Güncel bilgiler alınıyor…',create:'Yedek hazırlanıyor ve doğrulanıyor…',verify:'Yedek bütünlüğü kontrol ediliyor…',download:'Şifreli dosya hazırlanıyor…'}[busy]}</p>}
   {error&&<p role="alert" className="bc-feedback" data-tone="bad">{error}</p>}
   {notice&&<p role="status" className="bc-feedback" data-tone="ok">{notice}</p>}
   {stale&&<Information title="Son görülen arşiv bilgileri güncel değil" tone="warn">Sunucudan güncel arşiv durumu alınamadı. Eski bilgileri kesin sonuç olarak kullanmayın; yenileyin.</Information>}
   {!data&&!busy&&!stale&&<p className="bc-feedback">Yedekleme bilgisi alınamadı. Yenile düğmesiyle tekrar deneyin.</p>}
   {data&&data.configured!==true&&<Information title="Yedekleme yapılandırması doğrulanamadı" tone="warn">Yedekleme konumu ve sunucu ayarları için IT sorumlusuyla görüşün.</Information>}
   {canRecover&&(recovery?.running||recovery?.busy)&&section!=='recovery'&&<div className="bc-feedback" role="status">Kurtarma ekranında bir işlem devam ediyor veya sonuç bekleniyor. <CenterLink onClick={()=>go('recovery')}>Kurtarma durumunu aç</CenterLink></div>}
  </header>
  <nav id="bc-nav" className="bc-card bc-nav" aria-label="Veri güvenliği bölümleri">
   {centerSections.map(item=><button key={item.id} type="button" className="bc-nav-button" aria-current={section===item.id?'page':undefined} aria-controls={['recovery','system'].includes(item.id)&&section!==item.id?undefined:'bc-section-'+item.id} onClick={()=>go(item.id)}><span className="bc-nav-symbol"><CenterIcon name={item.icon} size={18}/></span><span>{item.label}</span></button>)}
  </nav>
  <CenterSection id="overview" active={section}><BackupOverview data={data} observation={observation} user={user} go={go} canRecover={canRecover}/></CenterSection>
  <CenterSection id="archives" active={section}><BackupArchive data={data} stale={stale} busy={busy} busyTarget={busyTarget} results={archiveResults} canRecover={canRecover} recovery={recovery} onVerify={name=>run('verify',name)} onDownload={name=>run('download',name)} onSelect={selectArchive} onCopy={copyName} onRefresh={()=>run()} go={go}/></CenterSection>
  <CenterSection id="protection" active={section}><ProtectionPanel data={data} stale={stale} go={go}/></CenterSection>
  <CenterSection id="history" active={section}><CombinedHistory canRecover={canRecover} user={user} active={section==='history'} onSessionExpired={onSessionExpired}/>{data?<>
  <div className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 id="bc-title-history" tabIndex={-1} className="font-display text-2xl font-semibold">İşlem geçmişi</h3><p className={muted}>Sunucunun gönderdiği son 30 teknik olay; eşleşebilen kayıtlar birlikte gösterilir.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={failedOnly} onChange={e=>{setFailedOnly(e.target.checked);setEventPage(0);}}/> Sadece hatalar</label></div>
   {stale&&<Information title="Geçmiş güncel değil" tone="warn">Son görülen olaylar gösteriliyor.</Information>}
   <div className="bc-guide-grid"><label className="bc-label">İşlem ara<input className="field" type="search" value={eventSearch} onChange={e=>{setEventSearch(e.target.value);setEventPage(0);}} placeholder="İşlem, tarih veya dosya adı"/></label><label className="bc-label">İşlem türü<select className="field" value={eventType} onChange={e=>{setEventType(e.target.value);setEventPage(0);}}><option value="all">Tüm işlemler</option>{[...new Set((data.events??[]).map(e=>eventParts(e).op))].filter(Boolean).map(op=><option key={op} value={op}>{eventLabel({event:op+'.ok'}).replace(/ başarılı$/,'')}</option>)}</select></label></div>
   {!groups.length&&<p className="mt-4 rounded-lg bg-stone-50 p-4 text-sm text-slate-500">{failedOnly||eventSearch||eventType!=='all'?'Filtrelere uyan olay bulunamadı.':'Henüz işlem kaydı yok.'}</p>}
   <div className="mt-2 divide-y divide-stone-100">{groups.slice(currentEventPage*pageSize,(currentEventPage+1)*pageSize).map((g,i)=>{const e=g.terminal,{state,op}=eventParts(e);const tone=g.hasFailure?'bad':state==='ok'?'ok':'neutral';return <article key={currentEventPage*pageSize+i} className="flex items-start gap-3 py-3"><Icon name={g.hasFailure?'alert':state==='ok'?'quality':'orders'} size={21} className={toneClass[tone]+' shrink-0'}/><div className="min-w-0 flex-1"><h4 className="text-sm font-semibold">{eventLabel(e)}</h4><p className="mt-1 text-xs text-slate-500">{dateLabel(e.at)} · {actorLabel(e.actor,user)}</p>{op==='create'&&e.actor==='scheduler'&&state==='ok'&&<p className="mt-1 text-xs text-slate-500">Yeni yedek alınmış veya mevcut planlı yedek kontrol edilmiş olabilir.</p>}{g.hasFailure&&<p className="mt-1 text-xs text-red-700">İşlem kaydını inceleyin; kontrollü testler de hata olarak kaydedilebilir.</p>}<EventDetails group={g}/></div><Status tone={tone}>{g.hasFailure?'Hata':state==='ok'?'Başarılı':state==='start'?'Başlangıç':state==='request'?'İstek':'Bilinmiyor'}</Status></article>;})}</div><Pager page={currentEventPage} count={groups.length} onPage={setEventPage}/>
  </div>
</>:<div className="bc-card bc-content-card"><CenterHeading id="history" title="İşlem geçmişi"/><p className="bc-muted text-sm">Güncel arşiv bilgileri henüz alınamadı.</p></div>}</CenterSection>
  <section id={'bc-section-'+(section==='system'?'system':'recovery')} className="bc-section" hidden={section!=='recovery'&&section!=='system'} aria-labelledby={'bc-title-'+(section==='system'?'system':'recovery')}>
   <div className={section==='system'?'bc-stack':'bc-card bc-content-card'}>
   {section!=='system'&&<><CenterHeading id="recovery" title="Veri kurtarma" description="Yedeğinizi ayrı bir ortamda açın ve inceleyin."/><Information title="Önce ayrı ortamda inceleyin">Son başarılı ayrı geri yükleme (görünen olaylar): {stale?'Güncel olay bilgisi alınamadı':lastRestore?dateLabel(lastRestore.at):'Son 30 olayda kayıt yok'}. Aktif sisteme geçiş ayrıca onay gerektirir.</Information></>}
   <RecoveryPanel items={items} user={user} onSessionExpired={onSessionExpired} selected={recoverySelection} onFinished={()=>run()} onObservation={setRecovery} section={section} go={go} storageLocked={actionBusy||stale||!data||data.configured!==true||data.busy===true}/>
   </div>
  </section>
  <CenterSection id="pitr" active={section}><div className="bc-card bc-content-card"><CenterHeading id="pitr" title="Zamana dönüş (PITR)" description="Belirli bir tarih ve saat için ayrı kurtarma provası; IT sorumlusu sunucuda yürütür."/><PitrPanel data={pitr} stale={pitrStale} canRecover={canRecover}/></div></CenterSection>
  <CenterSection id="documents" active={section}><DocumentGuide observation={observation} go={go} canRecover={canRecover} active={section==='documents'} locked={blocked} onSessionExpired={onSessionExpired}/></CenterSection>
  <CenterSection id="disaster" active={section}><DisasterGuide go={go}/></CenterSection>
  <CenterSection id="help" active={section}>
  <div className={panel}><h3 id="bc-title-help" tabIndex={-1} className="font-display text-2xl font-semibold">Yardım ve sıkça sorulan sorular</h3><p className={muted}>Yedekleme sisteminin kullanımı ve güvenlik sınırları hakkında bilgi alın.</p><div className="bc-guide-grid">{[['Önemli işlem öncesi güvenlik yedeği','archives'],['Yedeğimin sağlamlığını kontrol et','archives'],['Eski ERP çalışma alanını incele','recovery'],['Silinen kaydı ayrı ortamda bul','recovery'],['Yanlış işlemden önceki saate dön','pitr'],['Eski teknik resmi bul','documents'],['Yanlış sistem geçişini geri al','system'],['Sunucu açılmıyor','disaster']].map(([label,id])=><button className="bc-task" key={label} type="button" onClick={()=>go(id)}><span className="bc-task-icon"><CenterIcon name={centerSections.find(x=>x.id===id)?.icon||"help"}/></span><span className="bc-task-details"><strong>{label}</strong><span className="bc-muted text-xs">İşlem rehberini aç</span></span><CenterIcon name="arrow"/></button>)}</div><label className="bc-label">Sık sorulan sorularda ara<input className="field" type="search" value={helpSearch} onChange={e=>setHelpSearch(e.target.value)} placeholder="Örneğin şifreleme"/></label><div className="mt-3 divide-y divide-stone-100">{questions.filter(q=>q.join(' ').toLocaleLowerCase('tr-TR').includes(helpSearch.toLocaleLowerCase('tr-TR').trim())).map(([q,a])=><details key={q} className="py-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-[var(--accent)]">{q}</summary><p className="mt-2 pl-4 text-sm leading-relaxed text-slate-500">{a}</p></details>)}</div></div>
  </CenterSection>
 </section>;
}
