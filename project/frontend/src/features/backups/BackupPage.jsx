import {useEffect,useRef,useState} from 'react';
import {api} from '../../lib/api.js';
import {Icon} from '../../shell/icons.jsx';
import {backupLabel,backupSummary,dateLabel,sizeLabel,actorLabel,eventName,eventLabel,eventParts,groupEvents,filterBackups,health} from './backup-view.js';
import { RefreshButton } from '../../shared/refresh-button.jsx';

const panel='min-w-0 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6';
const secondary='inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
const primary=secondary+' bg-teal-800 !border-transparent text-white hover:bg-teal-900';
const muted='text-sm text-slate-500';
const toneClass={ok:'text-emerald-300',warn:'text-amber-300',bad:'text-red-700',neutral:'text-slate-500'};
const pageSize=5;
const questions=[
 ['Yedekleme nedir?','Veritabanının şifreli bir kopyasının alınmasıdır. Belge klasörü yapılandırılmışsa içindeki harici dosyalar da arşive eklenir.'],
 ['Her gün elle yedek almam gerekiyor mu?','Hayır. Windows zamanlayıcısı çalışıyorsa planlanan saatten sonra günlük yedek oluşturulur. Haftanın ve ayın sonunda ilgili planlı tür kullanılır. İsterseniz ayrıca manuel yedek alabilirsiniz.'],
 ['Yedek alınırken ERP kullanılabilir mi?','Normal mantıksal yedekleme sırasında ERP kullanılabilir; geçici performans etkisi olabilir.'],
 ['Bilgisayar bozulursa verilerim kurtarılabilir mi?','Sağlam ve fiziksel olarak bağımsız bir yedek ile şifreleme anahtarı erişilebiliyorsa yetkili yönetici geri yükleme yapabilir. Aynı diskteki iki kopya disk arızasına karşı yeterli değildir.'],
 ['İndirdiğim yedeği neden açamıyorum?','.erp dosyası şifrelidir. Normal dosya gibi açılmaz; yetkili yönetici uygun anahtar ve kurtarma araçlarıyla geri yükler.'],
 ['Yanlışlıkla bir kayıt silersem ne olur?','Uygun fiziksel temel yedek ve kesintisiz WAL arşivleri varsa belirli bir noktaya ayrı bir PostgreSQL kümesinde dönülebilir. Bu ekran PITR altyapısının canlı durumunu ölçmez.'],
 ['Bütünlük kontrolü ne işe yarar?','Şifreli arşivin doğrulanabilirliğini ve varsa harici dosya sayısını kontrol eder. Veritabanının gerçekten açılabildiğini doğrulamak için ayrı geri yükleme provası gerekir.'],
 ['Yedekleme başarısız olursa ne olur?','İşlem geçmişinde hata görünür. Bildirim ayarı ve e-posta sağlayıcısı çalışıyorsa sorumlu adrese uyarı gönderilir. Adresin tanımlı olması teslim edildiğini garanti etmez.'],
 ['Geri yüklemeyi kendim yapabilir miyim?','Hayır; mevcut verileri korumak için yetkili sistem yöneticisi ayrı kurtarma ortamında kontrollü geri yükleme yapar.'],
 ['Otomatik eski yedek temizliği ne demek?','Etkinse süresi dolan planlı yerel yedekler saklama kuralları ve doğrulanmış ikinci kopya koşullarıyla temizlenebilir. Manuel ve sürüm yedekleri bu otomatik temizliğe girmez. Kapalıysa otomatik yerel silme yapılmaz.'],
 ['Son otomatik kontrol ile son yedek neden farklı?','Zamanlayıcı mevcut günlük yedeği yeniden doğrulayabilir ve ikinci kopyayı kontrol edebilir. Bu durumda yeni dosya oluşturulmadan kontrol saati güncellenir.']
];
function Status({tone='neutral',children}){return <span className={'inline-flex items-center gap-1.5 text-xs font-semibold '+toneClass[tone]}><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current"/>{children}</span>;}
function Metric({label,value,detail,icon}){return <div className="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-4"><div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Icon name={icon}/>{label}</div><p className="font-display mt-2 break-words text-xl font-semibold text-slate-900 sm:text-2xl">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>;}
function Feature({icon,title,status,tone,children}){return <div className="flex flex-wrap items-start gap-3 border-b border-stone-200 py-3 last:border-b-0"><span className="rounded-lg bg-stone-100 p-2 text-teal-800"><Icon name={icon}/></span><div className="min-w-0 flex-1 basis-40"><h4 className="text-sm font-semibold">{title}</h4><p className="mt-1 text-xs leading-relaxed text-slate-500">{children}</p></div><Status tone={tone}>{status}</Status></div>;}
function Pager({page,count,onPage}){const max=Math.max(1,Math.ceil(count/pageSize));return count>pageSize?<div className="flex flex-wrap items-center justify-between gap-2 pt-3"><p className={muted}>{count} kayıt · Sayfa {page+1}/{max}</p><div className="flex gap-2"><button type="button" className={secondary} disabled={page===0} onClick={()=>onPage(page-1)}>Önceki</button><button type="button" className={secondary} disabled={page+1>=max} onClick={()=>onPage(page+1)}>Sonraki</button></div></div>:null;}
function EventDetails({group}){return <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer font-medium text-teal-800">Teknik kayıtlar ({group.entries.length})</summary><div className="mt-2 space-y-2 rounded-lg bg-stone-50 p-3">{group.entries.map((e,i)=><div key={i} className="break-all"><p>{dateLabel(e.at)} · {String(e.event??'—')}</p><p>İşlemi yapan: {String(e.actor??'—')} · Referans: {eventName(e)}</p></div>)}</div></details>;}

export default function BackupPage({onSessionExpired,user}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[stale,setStale]=useState(false);
 const [filter,setFilter]=useState('all'),[page,setPage]=useState(0),[eventPage,setEventPage]=useState(0),[failedOnly,setFailedOnly]=useState(false);
 const pending=useRef(null),request=useRef(0),running=useRef(false);
 async function run(action='refresh',name=''){
  if(running.current)return;
  running.current=true;const ticket=++request.current;
  setBusy(action);setError('');setNotice('');
  let succeeded=false,sessionExpired=false;
  try{
   if(action==='create'){
    pending.current??=crypto.randomUUID();
    await api('/backups',{method:'POST',body:{},idempotencyKey:pending.current});
    pending.current=null;succeeded=true;
    if(ticket===request.current)setNotice('Yedek oluşturma isteği başarıyla tamamlandı. Şifreli arşiv kontrol edildi.');
   }else if(action==='verify'){
    const result=await api('/backups/'+name+'/verify',{method:'POST',body:{}});succeeded=true;
    if(ticket===request.current)setNotice('Bütünlük kontrolü başarılı. Arşivdeki harici dosya sayısı: '+result.documents+'. Geri yükleme ayrı sınanır.');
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
   setError(e.message||'İşlem tamamlanamadı.');
  }finally{
   // Hatalı işlemlerde de olay geçmişini yenile. POST tekrarını otomatik yapma.
   if(ticket===request.current&&!sessionExpired){
    try{const next=await api('/backups');if(ticket===request.current){setData(next);setStale(false);}}
    catch(e){if(ticket===request.current){setStale(true);if(e.status===401)onSessionExpired();else setError(previous=>previous||((succeeded?'İşlem tamamlandı ancak ':'')+(e.message||'Güncel durum alınamadı.')));}}
    finally{if(ticket===request.current){running.current=false;setBusy('');}}
   }else if(ticket===request.current){running.current=false;setBusy('');}
  }
 }
 useEffect(()=>{run();return ()=>{request.current++;running.current=false;};},[]);
 async function copyName(name){
  try{await navigator.clipboard.writeText(name);setError('');setNotice('Teknik dosya adı kopyalandı.');}
  catch{setError('Dosya adı kopyalanamadı. Ayrıntılardaki metni seçip kopyalayabilirsiniz.');}
 }
 const items=data?.items??[];
 const summary=backupSummary(data);const state=health(data,stale);
 const visible=filterBackups(items,filter),currentPage=Math.min(page,Math.max(0,Math.ceil(visible.length/pageSize)-1));
 const groups=groupEvents(data?.events??[]).filter(g=>!failedOnly||g.hasFailure),currentEventPage=Math.min(eventPage,Math.max(0,Math.ceil(groups.length/pageSize)-1));
 const lastRestore=(data?.events??[]).find(e=>e.event==='restore.ok');
 const actionBusy=Boolean(busy),blocked=actionBusy||stale||Boolean(data?.busy);
 const mirrorStatus={reachable:'Erişilebilir',off:'Tanımlı değil',unavailable:'Erişilemiyor'}[data?.mirrorState]??'Bilinmiyor';
 return <section aria-label="Yedekleme ve veri güvenliği" className="space-y-5 text-slate-900">
  <div className={panel}>
   <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 flex-[1_1_16rem]"><p className="text-xs font-semibold uppercase tracking-widest text-teal-800">Veri güvenliği</p><h2 className="font-display mt-1 text-2xl font-semibold sm:text-3xl">Yedekleme yönetimi</h2><p className="mt-2 max-w-2xl text-sm text-slate-500">Şirket verilerinizin yedeklerini takip edin, güvenli kopyalar alın ve kurtarma seçeneklerini öğrenin.</p></div><div className="flex flex-wrap gap-2"><RefreshButton before className={secondary} disabled={actionBusy} onRefresh={()=>run()}/><button type="button" className={primary} disabled={!data||blocked} onClick={()=>run('create')}><Icon name="stock"/>{pending.current?'Aynı yedekleme isteğini tekrar dene':'Şimdi yedek al'}</button></div></div>
   {busy&&<p role="status" className="mt-4 rounded-xl bg-stone-50 p-3 text-sm">{{refresh:'Güncel bilgiler alınıyor…',create:'Yedek hazırlanıyor ve doğrulanıyor…',verify:'Yedek bütünlüğü kontrol ediliyor…',download:'Şifreli dosya hazırlanıyor…'}[busy]}</p>}
   {error&&<p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
   {notice&&<p role="status" className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
   {!data&&!busy&&<p className="mt-4 rounded-xl bg-stone-50 p-4 text-sm text-slate-500">Yedekleme bilgisi alınamadı. Yenile düğmesiyle tekrar deneyin.</p>}
   {data&&<><div className="mt-5 flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4"><Icon name={state.tone==='ok'?'quality':'alert'} size={28} className={toneClass[state.tone]+' shrink-0'}/><div><h3 className="font-semibold">{state.title}</h3><p className="mt-1 text-sm text-slate-500">{state.detail}</p><p className="mt-2 text-xs text-slate-500">Son doğrulanmış planlı kontrol: {dateLabel(data.lastCheck)} · İstanbul saati</p></div></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric icon="orders" label="Son oluşturulan yedek" value={summary.latest?dateLabel(summary.latest.at):'Kayıt yok'} detail={summary.latest?backupLabel(summary.latest.name):'Henüz dosya bulunmuyor'}/><Metric icon="settings" label="Planlanan saat" value={data.time??'Bilinmiyor'} detail="Her gün · Windows zamanlayıcısı gerekli"/><Metric icon="stock" label="Mevcut yerel yedek" value={items.length} detail={sizeLabel(summary.total)+' toplam · '+(summary.copies===null?'İkinci kopya sayısı bilinmiyor':summary.copies+'/'+items.length+' ikinci kopya mevcut')}/><Metric icon="report" label="Kullanılabilir disk alanı" value={sizeLabel(data.free)} detail="Yedekleme konumundaki boş alan"/></div>
   </>}
  </div>
  {data&&<><div className={panel}><h3 className="font-display text-lg font-semibold">Koruma özellikleri</h3><p className={muted}>Durumların ne anlama geldiğini ve ne zaman müdahale gerektiğini öğrenin.</p>
   <Feature icon="quality" title="Şifreli yedekleme" tone="ok" status="Yapılandırılmış">.erp arşivleri AES-256-GCM ile şifrelenir. Geri yükleme için anahtarın güvenli kopyası gerekir.</Feature>
   <Feature icon="stock" title="İkinci yedekleme konumu" status={mirrorStatus} tone={data.mirrorState==='reachable'?'ok':'warn'}>Ek kopyalar farklı bir konuma alınır. Erişilebilir olması fiziksel olarak bağımsız disk olduğunu veya bütünlüğün doğrulandığını göstermez.</Feature>
   <Feature icon="orders" title="Teknik belge yedekleme" status={data.documents?'Klasör tanımlı':'Klasör tanımlı değil'} tone={data.documents?'ok':'warn'}>Yapılandırılan klasördeki dosyalar yeni yedeklere dahil edilir. Her arşivdeki dosya sayısını bütünlük kontrolüyle öğrenebilirsiniz.</Feature>
   <Feature icon="alert" title="E-posta uyarıları" status={data.alertConfigured?'Bildirim alıcısı tanımlı':'Yapılandırılmamış'} tone={data.alertConfigured?'ok':'warn'}>Başarısız işlemlerde sorumlu kişiye uyarı gönderilmesi amaçlanır. Bu durum e-posta teslimini doğrulamaz.</Feature>
   <Feature icon="settings" title="Otomatik eski yedek temizliği" status={data.autoPrune?'Açık':'Kapalı'} tone="neutral">{data.autoPrune?'Süresi dolan planlı yerel yedekler, saklama ve ikinci kopya koşulları sağlanırsa temizlenir.':'Otomatik yerel silme yapılmaz. Disk alanını takip edin.'} Manuel ve sürüm yedekleri bu kurala dahil değildir.</Feature>
   <p className="mt-3 rounded-lg bg-stone-50 p-3 text-xs text-slate-500">Otomatik yedekleme ve temizlik ayarları sunucu yöneticisi tarafından yönetilir; bu ekran yapılandırmayı değiştirmez.</p>
  </div>
  <div className={panel}><div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-display text-lg font-semibold">Mevcut yedekler</h3><p className={muted}>Şifreli dosyaları kontrol edin veya güvenli şekilde indirin. Boyutlar yaklaşık değerlerdir (1 GB = 1000 MB).</p></div><label className="min-w-40 text-xs font-medium text-slate-500">Yedek türü<select className="field mt-1 !py-2" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="all">Tümü</option><option value="auto">Otomatik</option><option value="manual">Manuel</option><option value="release">Sürüm</option></select></label></div>
   {!visible.length&&<p className="my-4 rounded-lg bg-stone-50 p-4 text-sm text-slate-500">{items.length?'Bu filtreye uygun yedek bulunamadı.':'Henüz yedek bulunmuyor. Şimdi yedek al ile ilk arşivi oluşturabilirsiniz.'}</p>}
   <div className="mt-3 divide-y divide-stone-100">{visible.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(i=><article key={i.name} className="py-4"><div className="flex flex-wrap items-start gap-3"><span className="rounded-xl bg-stone-100 p-3 text-teal-800"><Icon name="stock" size={22}/></span><div className="min-w-0 flex-1 basis-32"><h4 className="font-semibold">{backupLabel(i.name)}</h4><p className="mt-1 text-xs text-slate-500">{dateLabel(i.at)} · {sizeLabel(i.bytes)}</p><div className="mt-1"><Status tone={data.mirrorState==='reachable'?(i.copyPresent?'ok':'warn'):'neutral'}>{data.mirrorState==='reachable'?(i.copyPresent?'İkinci kopya mevcut':'İkinci kopya eksik'):'İkinci kopya durumu bilinmiyor'}</Status></div></div><div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={blocked} onClick={()=>run('verify',i.name)}>Bütünlüğü kontrol et</button><button type="button" className={secondary} disabled={actionBusy||stale} onClick={()=>run('download',i.name)}>Şifreli yedeği indir</button></div></div><details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer font-medium text-teal-800">Dosya ayrıntıları</summary><div className="mt-2 space-y-1 rounded-lg bg-stone-50 p-3"><p className="break-all font-mono">{i.name}</p><p>Şifreleme: AES-256-GCM · Dosya varlığı tek başına bütünlük kanıtı değildir.</p><button type="button" className={secondary+' mt-2'} disabled={actionBusy} onClick={()=>copyName(i.name)}>Dosya adını kopyala</button></div></details></article>)}</div><Pager page={currentPage} count={visible.length} onPage={setPage}/>
  </div>
  <div className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-display text-lg font-semibold">Son aktiviteler</h3><p className={muted}>Sunucunun gönderdiği son 30 teknik olay; eşleşebilen kayıtlar birlikte gösterilir.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={failedOnly} onChange={e=>{setFailedOnly(e.target.checked);setEventPage(0);}}/> Sadece hatalar</label></div>
   {!groups.length&&<p className="mt-4 rounded-lg bg-stone-50 p-4 text-sm text-slate-500">{failedOnly?'Gösterilen olaylarda hata bulunamadı.':'Henüz işlem kaydı yok.'}</p>}
   <div className="mt-2 divide-y divide-stone-100">{groups.slice(currentEventPage*pageSize,(currentEventPage+1)*pageSize).map((g,i)=>{const e=g.terminal,{state,op}=eventParts(e);const tone=g.hasFailure?'bad':state==='ok'?'ok':'neutral';return <article key={currentEventPage*pageSize+i} className="flex items-start gap-3 py-3"><Icon name={g.hasFailure?'alert':state==='ok'?'quality':'orders'} size={21} className={toneClass[tone]+' shrink-0'}/><div className="min-w-0 flex-1"><h4 className="text-sm font-semibold">{eventLabel(e)}</h4><p className="mt-1 text-xs text-slate-500">{dateLabel(e.at)} · {actorLabel(e.actor,user)}</p>{op==='create'&&e.actor==='scheduler'&&state==='ok'&&<p className="mt-1 text-xs text-slate-500">Yeni yedek alınmış veya mevcut planlı yedek kontrol edilmiş olabilir.</p>}{g.hasFailure&&<p className="mt-1 text-xs text-red-700">İşlem kaydını inceleyin; kontrollü testler de hata olarak kaydedilebilir.</p>}<EventDetails group={g}/></div><Status tone={tone}>{g.hasFailure?'Hata':state==='ok'?'Başarılı':state==='start'?'Başlangıç':state==='request'?'İstek':'Bilinmiyor'}</Status></article>;})}</div><Pager page={currentEventPage} count={groups.length} onPage={setEventPage}/>
  </div>
  <div className={panel}><div className="flex items-start gap-3"><Icon name="quality" size={28} className="shrink-0 text-teal-800"/><div><h3 className="font-display text-lg font-semibold">Veri kurtarma ve iş sürekliliği</h3><p className={muted}>Kurtarma işlemleri mevcut ERP verilerini değiştirmeden, yetkili yönetici tarafından ayrı ortamda yapılmalıdır.</p></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-stone-200 bg-stone-50 p-4"><h4 className="font-semibold">Şifreli yedekten geri yükleme</h4><p className="mt-2 text-sm text-slate-500">Son başarılı geri yükleme kaydı (görünen olaylar):</p><p className="mt-1 text-sm font-medium">{lastRestore?dateLabel(lastRestore.at):'Son 30 olayda kayıt yok'}</p><p className="mt-2 text-xs text-slate-500">Sunucu yöneticisi Paket 10 kurulum notlarındaki restore-test komutunu kullanır.</p></div><div className="rounded-xl border border-stone-200 bg-stone-50 p-4"><h4 className="font-semibold">Belirli bir zamana geri dönüş (PITR)</h4><div className="mt-2"><Status>Canlı durum bu ekranda ölçülmüyor</Status></div><p className="mt-2 text-sm text-slate-500">Fiziksel temel yedek ve kesintisiz PostgreSQL işlem kayıtları (WAL) gerektirir. Canlı yapılandırma, saklama, şifreleme ve bağımsız depolama sistem yöneticisi tarafından doğrulanmalıdır.</p></div></div></div>
  </>}
  <div className={panel}><h3 className="font-display text-lg font-semibold">Yardım ve sıkça sorulan sorular</h3><p className={muted}>Yedekleme sisteminin kullanımı ve güvenlik sınırları hakkında bilgi alın.</p><div className="mt-3 divide-y divide-stone-100">{questions.map(([q,a])=><details key={q} className="py-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-[var(--accent)]">{q}</summary><p className="mt-2 pl-4 text-sm leading-relaxed text-slate-500">{a}</p></details>)}</div></div>
 </section>;
}
