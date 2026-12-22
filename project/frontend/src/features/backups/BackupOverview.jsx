import {ArchiveInsights} from './PremiumVisuals.jsx';
import {backupLabel,backupSummary,dateLabel,sizeLabel,actorLabel,eventLabel,eventParts,groupEvents} from './backup-view.js';
import {CenterIcon,CenterLink,Tone} from './center-ui.jsx';
import {protectionGuidance} from './overview-view.js';

function dateParts(value){
 if(!value||dateLabel(value)==='Kayıt yok')return {time:'—',date:'Kayıt yok'};
 const d=new Date(value);
 return {time:d.toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',second:'2-digit'}),date:d.toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric'})};
}
function Metric({icon,label,value,detail,sub,action,onClick}){
 return <div className="bc-card bc-metric" data-metric={icon}>
  <div className="bc-metric-label"><CenterIcon name={icon} size={18}/>{label}</div>
  <div className="bc-metric-number font-display">{value}</div>
  {sub&&<div className="bc-metric-sub">{sub}</div>}
  <p className="bc-muted text-xs leading-relaxed">{detail}</p>
  {action&&<CenterLink onClick={onClick}>{action}</CenterLink>}
 </div>;
}
function Task({icon,title,description,to,go,meta}){
 return <button type="button" className="bc-task" onClick={()=>go(to)}>
  <span className="bc-task-icon"><CenterIcon name={icon} size={23}/></span>
  <span className="bc-task-details"><span className="bc-task-title">{title}</span><span className="bc-muted text-sm leading-relaxed">{description}</span>{meta&&<span className="bc-task-meta">{meta}</span>}</span>
  <CenterIcon className="bc-task-arrow" name="arrow" size={18}/>
 </button>;
}
export default function BackupOverview({data,observation,user,go,canRecover}){
 const {current,headline,tone,detail,checks,issues,point,mirror}=observation;
 const summary=backupSummary(current?data:null);
 const latest=dateParts(summary.latest?.at);
 const lastCheck=dateParts(current?data.lastCheck:null);
 const latestPitr=dateParts(point.target);
 const recent=current?groupEvents(data.events??[]).slice(0,3):[];
 return <div className="bc-overview">
  <h3 id="bc-title-overview" tabIndex={-1} className="sr-only">Genel bakış</h3>
  <div className="bc-card bc-health" data-tone={tone}>
   <div className="bc-health-main">
    <div className="bc-health-icon"><CenterIcon name={tone==='warn'||tone==='bad'?'alert':'quality'} size={28}/></div>
    <div className="min-w-0">
     <h4 className="font-display text-xl font-semibold">{headline}</h4>
     <p className="bc-muted mt-1 text-sm leading-relaxed">{detail}</p>
     {current&&<p className="bc-muted mt-2 text-xs">Son doğrulanmış planlı kontrol: <strong>{dateLabel(data.lastCheck)}</strong> · İstanbul saati</p>}
    </div>
   </div>
   {current&&<Tone tone={tone}>{observation.checking?'İşlem devam ediyor':issues.length?issues.length+' inceleme maddesi':'Gözlem tamamlandı'}</Tone>}
  </div>
  <div className="bc-metrics">
   <Metric icon="stock" label="Son yerel arşiv" value={current?latest.time:'—'} sub={current&&summary.latest?latest.date:null} detail={current&&summary.latest?'Dosya zamanı · '+backupLabel(summary.latest.name):current?'Henüz arşiv bulunmuyor':'Güncel veri yok'} action="Yedek arşivine git" onClick={()=>go('archives')}/>
   <Metric icon="clock" label="Otomatik yedekleme" value={current&&data.time?data.time:'—'} sub="Planlanan günlük saat" detail={current&&data.lastCheck?'Son planlı kontrol: '+lastCheck.date+' '+lastCheck.time:'Planlı kontrol doğrulanamadı'} action="Koruma durumunu incele" onClick={()=>go('protection')}/>
   <Metric icon="server" label="Yerel yedekler" value={current?data.items?.length??'—':'—'} sub={current?sizeLabel(summary.total)+' toplam':null} detail={current?('İkinci kopya: '+mirror.value):'Arşiv envanteri doğrulanamadı'} action="Arşiv ve kopyalar" onClick={()=>go('archives')}/>
   <Metric icon="clock" label="Son sınanan PITR hedefi" value={point.target?latestPitr.time:'—'} sub={point.target?latestPitr.date:null} detail={point.target?'Gerçek prova hedefi; diğer zamanlar ayrı sınanır.':point.value} action="Zaman bazlı kurtarma" onClick={()=>go('pitr')}/>
  </div>
  <ArchiveInsights items={data?.items} current={current} go={go}/>
  <div className="bc-overview-columns"><div className="bc-overview-column">
   <div className="bc-card bc-content-card">
    <div className="bc-card-heading"><div><h4 className="font-display text-xl font-semibold">Ne yapmak istiyorsunuz?</h4><p className="bc-muted text-sm mt-1">İhtiyacınıza uygun işlemi seçin.</p></div></div>
    <div className="bc-task-list">
     <Task icon="stock" title="Yedeklerimi incelemek istiyorum" description="Arşivleri görüntüleyin, bütünlüğünü kontrol edin veya indirin." to="archives" go={go}/>
     <Task icon="quality" title="Eski iş kayıtlarıma ulaşmak istiyorum" description="Yedeği ayrı ortamda kurtarın; aktif ERP olduğu gibi kalır." to="recovery" go={go} meta={canRecover?'Ayrı ortam · canlı sistem değişmez':'Kurtarma için yetki gerekli'}/>
     <Task icon="clock" title="Belirli bir tarih ve saate dönmek istiyorum" description="Kurtarma aralığını ve IT sorumlusu için prova seçeneklerini inceleyin." to="pitr" go={go} meta="PITR · yönetici işlemi"/>
     <Task icon="orders" title="Eski bir teknik belgeyi bulmak istiyorum" description="Arşivdeki belgeler ve kayıtlı dosya sürümleri hakkında bilgi alın." to="documents" go={go}/>
    </div>
   </div>
   <div className="bc-card bc-content-card bc-critical-card">
    <div className="bc-card-heading"><h4 className="font-display text-lg font-semibold">Kritik durumlar</h4></div>
    <Task icon="settings" title="Aktif ERP sistemini değiştirmek" description="Güvenli geçiş ve önceki sisteme dönüş koşulları." to="system" go={go} meta="Bakım kesintisi · yetkili yönetici"/>
    <Task icon="life" title="ERP sunucusu çalışmıyor" description="Bağımsız kurtarma aracı ve gerekli hazırlıklar." to="disaster" go={go}/>
   </div>
   <div className="bc-card bc-content-card">
    <div className="bc-card-heading"><h4 className="font-display text-lg font-semibold">Son işlemler</h4><CenterLink onClick={()=>go('history')}>Tüm geçmiş</CenterLink></div>
    {!recent.length&&<p className="bc-muted py-3 text-sm">{current?'Görünen olaylarda kayıt yok.':'Güncel olay bilgisi alınamadı.'}</p>}
    <div className="bc-recent-list">{recent.map((group,i)=>{
     const e=group.terminal,{state}=eventParts(e);
     const result=group.hasFailure?'Hata':state==='ok'?'Başarılı':state==='request'?'İstek':state==='start'?'Başladı':'Bilinmiyor';
     return <div className="bc-recent-row" key={i}><CenterIcon name={group.hasFailure?'alert':'orders'} size={20} className="shrink-0"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold break-words">{eventLabel(e)}</p><p className="bc-muted text-xs mt-1">{dateLabel(e.at)} · {actorLabel(e.actor,user)}</p></div><Tone tone={group.hasFailure?'bad':state==='ok'?'ok':'neutral'}>{result}</Tone></div>;
    })}</div>
   </div>
   </div><div className="bc-overview-column">
   <div className="bc-card bc-content-card">
    <div className="bc-card-heading"><div><h4 className="font-display text-xl font-semibold">Koruma durumu</h4><p className="bc-muted mt-1 text-sm">Gözlenen sonuçlar ve gereken adımlar.</p></div><CenterIcon name="quality" size={23}/></div>
    {!current?<p className="bc-muted text-sm py-4">Güncel koruma bilgisi alınamadı. Yenileyin.</p>:<>
     <div className="bc-protection-rows">{[...issues,...checks.filter(c=>!issues.includes(c))].map(c=>{const guidance=protectionGuidance(c);return <button type="button" key={c.id} onClick={()=>go(c.destination)} className="bc-check-row" title={c.detail}>
      <span className="bc-check-content"><span className="bc-check-top"><span className="bc-check-label">{c.label}</span><Tone tone={c.tone}>{c.value}</Tone></span><span className="bc-check-detail">{guidance.owner&&<strong className="bc-check-owner">{guidance.owner} · </strong>}{guidance.text}</span></span><CenterIcon name="chevron" size={16}/>
     </button>;})}</div>
     <div className="bc-storage-line"><div><span className="bc-muted text-xs">Birincil depo boş alanı</span><p className="font-display text-xl font-semibold mt-1">{sizeLabel(data.free)}</p></div><CenterLink onClick={()=>go('protection')}>Ayrıntılar</CenterLink></div>
     <p className="bc-muted text-xs mt-3">Kopya mevcudiyeti, doğrulanmış bütünlük veya fiziksel bağımsızlık anlamına gelmez.</p>
    </>}
   </div>



   </div>
  </div>
 </div>;
}
