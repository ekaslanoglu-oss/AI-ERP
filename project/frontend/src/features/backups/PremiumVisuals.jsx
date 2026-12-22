import {useState,useMemo} from 'react';
import {CenterIcon,CenterLink,Tone} from './center-ui.jsx';
import {sizeLabel} from './backup-view.js';
import {archiveInsights,capacityObservation,comparisonScale} from './premium-model.js';

const number=n=>n.toLocaleString('tr-TR');
const displayDay=day=>day.slice(8,10)+'.'+day.slice(5,7);
function ChartsEmpty({children}){return <div className="bc-chart-empty"><CenterIcon name="report" size={26}/><span>{children}</span></div>;}
export function ArchiveInsights({items,current,go}){
 const [days,setDays]=useState(7);
 const model=useMemo(()=>archiveInsights(items,current,days),[items,current,days]);
 return <div className="bc-insight-grid">
  <section className="bc-card bc-content-card bc-chart-card" aria-label="Arşiv aktivitesi">
   <div className="bc-card-heading"><div><h4 className="font-display text-lg font-semibold">Arşiv aktivitesi</h4><p className="bc-muted text-xs mt-1">Mevcut yerel dosyaların tarih dağılımı</p></div><div className="bc-segments" role="group" aria-label="Grafik tarih aralığı">{[7,30].map(d=><button key={d} type="button" aria-pressed={days===d} onClick={()=>setDays(d)}>{d} gün</button>)}</div></div>
   {!model?<ChartsEmpty>Güncel arşiv bilgisi alınamadı.</ChartsEmpty>:<>
    <div className="bc-chart-total"><strong>{number(model.total)}</strong><span>arşiv · {displayDay(model.from)} – {displayDay(model.to)}</span></div>
    {model.total===0?<ChartsEmpty>Bu tarih aralığında mevcut arşiv yok.</ChartsEmpty>:<div className="bc-chart-wrap"><div className="bc-chart-axis" aria-hidden="true"><span>{model.peak}</span><span>{Math.floor(model.peak/2)}</span><span>0</span></div><div className="bc-bar-chart" style={{'--bc-days':days}} role="img" aria-label={model.buckets.map(x=>displayDay(x.day)+': '+x.count+' arşiv').join('; ')}>
      {model.buckets.map((b,i)=><div className="bc-chart-column" key={b.day} title={displayDay(b.day)+': '+b.count+' arşiv'}><div className="bc-chart-track"><span className="bc-chart-bar" style={{height:b.count/model.peak*100+'%'}}>{b.count>0&&days===7&&<span className="bc-chart-value">{b.count}</span>}</span></div><span className="bc-chart-date">{days===7||i===0||i===days-1||i%5===0?displayDay(b.day):'\u00a0'}</span></div>)}</div></div>}
    {model.excluded>0&&<p className="bc-muted text-xs">Tarihi doğrulanamayan {model.excluded} arşiv dağılıma alınmadı.</p>}
    <p className="bc-muted text-xs">Dosya zamanı esas alınır. Silinmiş veya uzak depoda kalan dosyalar bu grafiğe dahil değildir.</p>
   </>}
  </section>
  <section className="bc-card bc-content-card bc-chart-card" aria-label="Arşiv türleri">
   <div className="bc-card-heading"><div><h4 className="font-display text-lg font-semibold">Yedek türleri</h4><p className="bc-muted text-xs mt-1">Seçilen tarih aralığı</p></div><CenterIcon name="stock" size={23}/></div>
   {!model?<ChartsEmpty>Dağılım doğrulanamadı.</ChartsEmpty>:model.total===0?<ChartsEmpty>Gösterilecek arşiv bulunmuyor.</ChartsEmpty>:<>
    <div className="bc-distribution" role="img" aria-label={model.kinds.map(x=>x.label+': '+x.count).join('; ')}>{model.kinds.filter(x=>x.count>0).map(x=><span key={x.key} data-kind={x.color} title={x.label+': '+x.count} style={{width:x.count/model.total*100+'%'}}/>)}</div>
    <div className="bc-type-legend">{model.kinds.map(x=><div key={x.key}><i data-kind={x.color}/><span>{x.label}</span><strong>{number(x.count)}</strong></div>)}</div>
   </>}
   <CenterLink onClick={()=>go('archives')}>Arşivleri incele</CenterLink>
  </section>
 </div>;
}
export function CapacityRing({capacity,label}){
 const info=capacityObservation(capacity);
 return <div className="bc-capacity-chart">
  <div className="bc-ring" data-available={Boolean(info)} data-state={capacity?.state||'unknown'} style={{'--bc-used':(info?.percent??0)+'%'}} role="img" aria-label={info?label+' doluluk '+info.percent.toLocaleString('tr-TR',{maximumFractionDigits:1})+' yüzde':label+' kapasite ölçülemedi'}><div><strong>{info?info.percent.toLocaleString('tr-TR',{maximumFractionDigits:1})+'%':'—'}</strong><span>Doluluk</span></div></div>
  <div className="bc-capacity-numbers"><span>Boş alan<strong>{sizeLabel(info?.free??capacity?.free)}</strong></span><span>Toplam alan<strong>{sizeLabel(info?.total)}</strong></span></div>
 </div>;
}
export function CopyTopology({inventory,data}){
 const rows=[{label:'Birincil depo',count:inventory.count,state:'reachable'},{label:'İkinci depo',count:inventory.mirror.count,state:data.mirrorState},{label:'Uzak depo',count:inventory.offsite.count,state:data.offsiteState}];
 return <section className="bc-topology bc-guide-box" aria-label="Yedekleme kopya mimarisi">
  <div className="bc-section-heading"><div><h4 className="font-semibold text-lg">Yedekleme mimarisi</h4><p className="bc-muted text-xs mt-1">Yerel ve ek arşivlerin gözlenen mevcudiyeti</p></div><CenterIcon name="server" size={24}/></div>
  <div className="bc-topology-origin"><CenterIcon name="quality" size={22}/><span>ADMASOL ERP</span></div><div className="bc-topology-wire" aria-hidden="true"/>
  <div className="bc-topology-grid">{rows.map(x=><div className="bc-topology-node" key={x.label}><CenterIcon name="server" size={25}/><strong>{x.label}</strong><span className="bc-topology-number">{x.count==null?'—':x.count+' / '+inventory.count}</span><Tone tone={x.state==='unavailable'?'bad':x.state==='reachable'&&x.count===inventory.count?'neutral':'warn'}>{x.count==null?x.state==='off'?'Tanımlı değil':x.state==='unavailable'?'Erişilemiyor':'Bilinmiyor':inventory.count===0?'Arşiv yok':x.count===inventory.count?'Dosya mevcudiyeti':'Eksik veya bilinmiyor'}</Tone></div>)}</div>
  <p className="bc-muted text-xs">Şema hedef konumları gösterir; bağımsız fiziksel disk, bütünlük veya kurtarma kanıtı değildir.</p>
 </section>;
}
export function CompareCounts({rows}){
 return <div className="bc-compare-chart"><div className="bc-compare-legend"><span><i/>Aktif ERP</span><span><i/>Hedef ERP</span></div>
  {rows.map(r=>{const ratio=comparisonScale(r.active,r.target);return <div className="bc-compare-row" key={r.key}><strong>{r.label}</strong>{ratio?<div className="bc-compare-pair" role="img" aria-label={r.label+': aktif '+r.active+', hedef '+r.target}><div><span className="bc-compare-track"><i style={{width:ratio.active+'%'}}/></span><span>{r.active}</span></div><div><span className="bc-compare-track"><i style={{width:ratio.target+'%'}}/></span><span>{r.target}</span></div></div>:<span className="bc-muted text-xs">Karşılaştırma için iki değer gerekli.</span>}</div>;})}
  <p className="bc-muted text-xs">Her iş grubu kendi iki değerine göre ölçeklenir.</p>
 </div>;
}
