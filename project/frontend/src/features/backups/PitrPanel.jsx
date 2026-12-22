import {useEffect,useState} from 'react';
import {dateLabel,sizeLabel} from './backup-view.js';
import {drillCommand,istanbulTarget,localForInput} from './pitr-view.js';
import {fromTurkishDay,toTurkishDay,timelineModel} from './journey-view.js';
import {pitrObservation} from './center-view.js';
import {validDay} from './archive-view.js';
import {Information,Tone,CenterIcon} from './center-ui.jsx';

function Metric({label,children}){return <div className="bc-guide-box"><dt className="bc-muted text-xs">{label}</dt><dd className="font-semibold text-sm break-words">{children}</dd></div>;}
export default function PitrPanel({data,stale,canRecover}){
 const [day,setDay]=useState(''),[time,setTime]=useState(''),[port,setPort]=useState('55434'),[notice,setNotice]=useState('');
 const current=canRecover&&!stale?data:null;
 const state=!canRecover?'restricted':current?.state||'unknown';
 const observed=['warning','observed'].includes(state),c=observed?current.candidate:null,checked=observed?current.checked:null;
 useEffect(()=>{setDay('');setTime('');setNotice('');},[c?.baseId,c?.markId,c?.from,c?.to]);
 const isoDay=fromTurkishDay(day),target=validDay(isoDay)&&/^\d\d:\d\d(?::\d\d)?$/.test(time)?isoDay+'T'+time:'';
 const cmd=canRecover&&!stale?drillCommand(c,target,port):null;
 const proof=pitrObservation(current,stale,canRecover).target;
 const timeline=timelineModel(c,checked,istanbulTarget(target));
 const labels={restricted:'Kurtarma yetkisi gerekli',off:'Henüz etkin değil',unknown:'Durum doğrulanamadı',warning:'Yönetici kontrolü gerekli',observed:'Arşivleme gözlendi'};
 return <div className="bc-stack">
  <div className="bc-feedback" data-tone={state==='observed'?'neutral':'warn'}><div className="bc-section-heading"><strong>{labels[state]||labels.unknown}</strong><span className="text-xs">İstanbul (UTC+3)</span></div></div>
  <Information title="Yanlış işlemden önceki zamana erişin">Fiziksel temel yedek ve arşivlenen işlem kayıtlarıyla ayrı bir veritabanı oluşturulur. Seçilen hedef gerçek bir kurtarma provasıyla sınanmalıdır. Aktif ERP kendiliğinden değişmez.</Information>
  {observed&&<div className="bc-pitr-summary"><div><CenterIcon name="stock" size={23}/><span>Son fiziksel temel yedek<strong>{dateLabel(current.baseAt)}</strong></span></div><div><CenterIcon name="clock" size={23}/><span>Son WAL arşivleme olayı<strong>{dateLabel(current.lastArchivedAt)}</strong></span></div><div><CenterIcon name="quality" size={23}/><span>Gerçek prova hedefi<strong>{proof?dateLabel(proof):"Doğrulanmış hedef yok"}</strong></span></div></div>}
  <div className="bc-flow-grid">
   <div className="bc-guide-box"><h4 className="font-semibold text-lg">Kurtarma zaman çizelgesi</h4>
    {timeline?<><div className="bc-timeline-times"><div><span>Başlangıç</span><strong>{dateLabel(timeline.start)}</strong></div><div><span>Son aday zaman</span><strong>{dateLabel(timeline.end)}</strong></div></div>
     <div className="bc-timeline" role="img" aria-label={'Aday zaman aralığı '+dateLabel(timeline.start)+' ile '+dateLabel(timeline.end)+(timeline.proofPosition!==null?', sınanan hedef '+dateLabel(timeline.proof):'')+(timeline.targetPosition!==null?', seçilen hedef '+dateLabel(istanbulTarget(target)):'')}>
      <div className="bc-timeline-rail"/>{timeline.proofPosition!==null&&<span className="bc-timeline-pin" style={{left:timeline.proofPosition+'%'}}/>}{timeline.targetPosition!==null&&<span className="bc-timeline-pin bc-timeline-selected" style={{left:timeline.targetPosition+'%'}}/>}
     </div><div className="bc-timeline-legend"><span><i/>Kurtarma adayı</span><span><i className="bc-proof-dot"/>Gerçek prova hedefi</span>{timeline.targetPosition!==null&&<span><i className="bc-selected-dot"/>Seçtiğiniz hedef</span>}</div><p className="bc-muted text-xs">Aday aralık, kesintisiz zincirin doğrulandığını veya tüm saatlerin kurtarılabilir olduğunu garanti etmez.</p></>:<p className="bc-muted text-sm">Geçerli aday zaman aralığı alınamadı. IT sorumlusu zincir durumunu incelemeli.</p>}
    <div className="bc-proof-card"><span className="bc-muted text-xs">Son gerçek kurtarma provası</span><strong>{proof?dateLabel(proof):'Doğrulanmış hedef görünmüyor'}</strong>{checked&&<><span className="bc-muted text-xs">Son kontrol: {dateLabel(checked.at)} · {checked.segments} WAL</span><span className="bc-muted text-xs">Kontrol aralığı: {dateLabel(checked.from)} – {dateLabel(checked.to)}</span></>}{timeline?.proof&&timeline.proofPosition===null&&<Tone>Bu hedef güncel aday aralığının dışında</Tone>}</div>
    <Information title="Belge zamanı ayrı ele alınır" tone="warn">Harici dosyalar WAL ile aynı saniyeye dönmez. Belge koruma bölümündeki geçmiş sürüm adımlarını uygulayın.</Information>
    {c&&<><h5 className="font-semibold">Hedef tarih ve saat</h5><div className="bc-guide-grid"><label className="bc-label">Tarih (GG.AA.YYYY)<input className="field" type="text" placeholder="22.12.2026" maxLength={10} value={day} onChange={e=>{setDay(e.target.value);setNotice('');}}/></label><label className="bc-label">Saat (SS:DD:ss)<input className="field" type="text" placeholder="14:35:00" maxLength={8} value={time} onChange={e=>{setTime(e.target.value);setNotice('');}}/></label></div>
     {(day||time)&&timeline?.targetPosition==null&&<p role="status" className="bc-feedback" data-tone="warn">Aralık sınırları dışında veya eksik tarih/saat. Aday aralığının içinden geçerli bir hedef seçin.</p>}
     {timeline?.proofPosition!=null&&<button type="button" className="bc-action" onClick={()=>{const value=localForInput(timeline.proof);setDay(toTurkishDay(value.slice(0,10)));setTime(value.slice(11));setNotice('');}}>Son sınanan hedefi seç</button>}{timeline?.targetPosition!=null&&<Tone>Prova için aday hedef: {dateLabel(istanbulTarget(target))}</Tone>}
    </>}
   </div>
   <aside className="bc-stack"><div className="bc-guide-box"><CenterIcon name="clock" size={26}/><h4 className="font-semibold">IT sorumlusunun işlemi</h4><ol className="bc-ordered"><li>Hedef zamanı ve arşiv zincirini kontrol edin.</li><li>Yeni, boş bir yerel PostgreSQL portu ve ayrı kurtarma alanı hazırlayın.</li><li>Prova komutunu sunucuda gerekli yapılandırmayla çalıştırın.</li><li>Sonuç raporunu ve iş kayıtlarını doğrulayın.</li></ol>{c&&<><label className="bc-label">Ayrı yerel port<input className="field" type="number" min="1024" max="65535" value={port} onChange={e=>{setPort(e.target.value);setNotice('');}}/></label>{cmd&&<code className="bc-code">{cmd}</code>}<button type="button" className="bc-action bc-primary" disabled={!cmd} onClick={async()=>{try{await navigator.clipboard.writeText(cmd);setNotice('Prova komutu kopyalandı. İşlem başlatılmadı.');}catch{setNotice('Komutu seçerek kopyalayabilirsiniz.');}}}>Prova komutunu kopyala</button>{(day&&time&&!cmd)&&<p className="bc-muted text-xs">Geçerli hedef ve izinli boş port gereklidir.</p>}{notice&&<p role="status" className="bc-feedback">{notice}</p>}</>}<p className="bc-muted text-xs">Tarayıcıdan PITR başlatılmaz. IT, kurulumdaki config ve operator-env ayarlarını kullanmalıdır.</p></div></aside>
  </div>
  {observed&&<details className="bc-guide-box"><summary className="font-semibold cursor-pointer">Teknik durum ve zincir ayrıntıları</summary><dl className="bc-tech-grid mt-3">
   <Metric label="Arşiv modu">{current.archiveMode==='on'?'Açık':'Kapalı veya farklı'}</Metric><Metric label="Son arşivleme olayı">{dateLabel(current.lastArchivedAt)}</Metric><Metric label="Arşiv komutu">{current.archiveCommandVerified?'Doğrulandı':'Doğrulanamadı'}</Metric><Metric label="Son fiziksel temel yedek">{dateLabel(current.baseAt)}</Metric><Metric label="En düşük boş depo alanı">{sizeLabel(current.minimumFreeBytes)}</Metric>
   {current.lastTick&&<Metric label="Son planlı PITR çalışması">{current.lastTick.ok?'Tamamlandı':'Başarısız'} · {dateLabel(current.lastTick.at)}</Metric>}
   {current.lastOperator&&!current.lastOperator.ok&&<Metric label="Son yönetici hatası">{current.lastOperator.error}</Metric>}{current.lastFailedAt&&<Metric label="Son arşivleme hatası">{dateLabel(current.lastFailedAt)}</Metric>}
   {current.capacity&&Object.entries({source:'Kaynak PostgreSQL',primary:'Birincil arşiv',mirror:'İkinci arşiv',scratch:'Kurtarma alanı',offsite:'Uzak arşiv'}).map(([k,label])=>current.capacity[k]&&<Metric key={k} label={label}>{sizeLabel(current.capacity[k].free)} · {({ok:'Alan gözlendi',warning:'Alan az',critical:'Kritik',unknown:'Ölçülemedi'})[current.capacity[k].state]||'Bilinmiyor'}</Metric>)}
   <Metric label="Uzak arşiv">{current.offsiteConfigured===true?'Tanımlı':current.offsiteConfigured===false?'Tanımsız':'Bilinmiyor'}</Metric><Metric label="Belge sürümleri">{current.documentSnapshots===true?'Planlanabilir':current.documentSnapshots===false?'Kapalı':'Bilinmiyor'}</Metric><Metric label="Eski zincir taşıma">{current.autoRetention===true?'Otomatik (koşullu)':current.autoRetention===false?'Yönetici onaylı / kapalı':'Bilinmiyor'}</Metric>
   {current.lastProtection&&<Metric label="Son koruma görevi">{current.lastProtection.ok?'Tamamlandı':'Başarısız'} · {dateLabel(current.lastProtection.at)} {current.lastProtection.error||''}</Metric>}
  </dl><p className="bc-muted text-xs mt-2">Uzak arşiv ayrı prova gerektirir. Canlı PostgreSQL işlem günlüklerini elle silmeyin.</p></details>}
 </div>;
}
