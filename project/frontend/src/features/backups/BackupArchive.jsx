import {toTurkishDay,fromTurkishDay} from './journey-view.js';
import {useState} from 'react';
import {backupKind,backupLabel,dateLabel,sizeLabel} from './backup-view.js';
import {CenterHeading,CenterIcon,CenterLink,Tone,Information} from './center-ui.jsx';
import {archiveTypes,archiveDateRange,defaultArchiveQuery,archiveCopy,archiveInventory,archiveQuery,archivePage,archiveVerification,visibleVerification,archiveActions} from './archive-view.js';

function InventoryCard({icon,label,value,detail,tone='neutral'}){
 return <div className="bc-archive-stat"><div className="bc-metric-label"><CenterIcon name={icon} size={17}/>{label}</div><p className="font-display bc-archive-stat-number" data-tone={tone}>{value}</p><p className="bc-muted text-xs">{detail}</p></div>;
}
function CopyLine({label,copy}){return <div className="bc-copy-line"><span>{label}</span><Tone tone={copy.tone}>{copy.label}</Tone></div>;}
function Action({icon,children,label,disabled,onClick,primary=false}){
 return <button type="button" className={'bc-archive-action'+(primary?' bc-archive-primary':'')} aria-label={label} disabled={disabled} onClick={onClick}><CenterIcon name={icon} size={16}/>{children}</button>;
}
function Verification({result,checking,current}){
 if(checking)return <Tone>Kontrol sürüyor</Tone>;
 if(!current)return <Tone tone="warn">Güncel değil</Tone>;
 if(!result)return <Tone>Doğrulama kaydı yok</Tone>;
 return <div className="bc-verification"><Tone tone={result.state==='ok'?'ok':'warn'}>{result.state==='ok'?'Kontrol başarılı':'Kontrol tamamlanamadı'}</Tone><span className="bc-muted text-xs">{dateLabel(result.at)}</span>{result.state==='ok'&&<span className="bc-muted text-xs">{result.documents} harici dosya</span>}</div>;
}
function ArchiveDetails({item,result,current,onCopy,busy}){
 return <div className="bc-archive-details">
  <div className="bc-file-name"><div><p className="bc-muted text-xs font-semibold">Orijinal dosya adı</p><p className="font-mono text-sm">{item.name}</p></div><Action icon="orders" disabled={busy} onClick={()=>onCopy(item.name)}>Adı kopyala</Action></div>
  <dl className="bc-archive-detail-grid">
   <div><dt>Dosya zamanı (İstanbul)</dt><dd>{dateLabel(item.at)}</dd></div>
   <div><dt>Arşiv boyutu</dt><dd>{sizeLabel(item.bytes)}</dd></div>
   <div><dt>Şifreleme biçimi</dt><dd>AES-256-GCM (.erp)</dd></div>
   <div><dt>Harici dosya sayısı</dt><dd>{result?.state==='ok'?result.documents:'Bütünlük kontrolü gerekli'}</dd></div>
   <div><dt>Arşivdeki yedek başlangıcı</dt><dd>{result?.state==='ok'&&result.startedAt?dateLabel(result.startedAt):'Doğrulanmış bilgi yok'}</dd></div>
   <div><dt>Arşiv paket sürümü</dt><dd>{result?.state==='ok'&&result.release?result.release:'Doğrulanmış bilgi yok'}</dd></div>
  </dl>
  {result?.state==='ok'?<p className="bc-muted text-xs">Birincil arşivin son bütünlük kontrolünden alınan gözlemdir. Envanter adı, boyutu ve tarihi değişmediği sürece görüntülenir; içerik hash'i veya güncel kopya/geri yükleme garantisi değildir.</p>:<p className="bc-muted text-xs">{current?'Dosya zamanı, arşivin içindeki doğrulanmış yedekleme başlangıcından farklı olabilir. Bütünlük kontrolü veritabanının açılabildiğini kanıtlamaz.':'Bu ayrıntılar son görülen envantere aittir.'}</p>}
 </div>;
}
export default function BackupArchive({data,stale,busy,busyTarget,results,canRecover,recovery,onVerify,onDownload,onSelect,onCopy,onRefresh,go}){
 const [query,setQuery]=useState({...defaultArchiveQuery}),[page,setPage]=useState(0),[limit,setLimit]=useState(10),[expanded,setExpanded]=useState(null);
 const items=Array.isArray(data?.items)?data.items:[];
 const current=!stale&&data?.configured===true;
 const state={stale:!current,mirrorState:data?.mirrorState,offsiteState:data?.offsiteState};
 const inventory=archiveInventory(items,state);
 const filtered=archiveQuery(items,query,state),pagination=archivePage(filtered.rows,page,limit);
 const update=(key,value)=>{setQuery(previous=>({...previous,[key]:value}));setPage(0);setExpanded(null);};
 const reset=()=>{setQuery({...defaultArchiveQuery});setPage(0);setExpanded(null);};
 const movePage=index=>{setPage(index);setExpanded(null);};
 const quick=days=>{setQuery(previous=>({...previous,...(days?archiveDateRange(days):{from:'',to:''})}));setPage(0);setExpanded(null);};
 const hasFilters=Object.keys(defaultArchiveQuery).some(key=>query[key]!==defaultArchiveQuery[key]);
 return <div className="bc-card bc-content-card bc-archive">
  <CenterHeading id="archives" title="Yedek arşivi" description="Birincil depodaki .erp arşivlerini bulun, kontrol edin, indirin veya ayrı kurtarmada inceleyin."><CenterLink onClick={()=>go('protection')}>Depolama durumu</CenterLink></CenterHeading>
  {!current&&<Information title={data?'Arşiv bilgisi güncel değil':'Arşiv bilgisi bekleniyor'} tone="warn">{data?'Aşağıdaki kayıtlar son görülen envantere aittir. Doğrula, indir ve kurtarmaya seç işlemleri güncel durum alınana kadar kapalıdır.':'Sunucu bilgisi alınmadan dosya işlemleri başlatılamaz.'} <button type="button" className="bc-link" disabled={!!busy} onClick={onRefresh}>Yeniden kontrol et</button></Information>}
  {current&&data.busy===true&&<Information title="Sunucuda yedek işlemi devam ediyor">Doğrulama ve kurtarma seçimi, sunucudaki işlem bitip durum yenilenince kullanılabilir.</Information>}
  <div className="bc-archive-stats" aria-label={current?'Arşiv envanteri':'Son görülen arşiv envanteri'}>
   <InventoryCard icon="stock" label={current?'Yerel arşiv':'Son görülen arşiv'} value={data?inventory.count:'—'} detail={data?sizeLabel(inventory.total)+' toplam':'Envanter bekleniyor'}/>
   <InventoryCard icon="server" label="İkinci konum" value={inventory.mirror.count===null?'—':inventory.mirror.count+'/'+inventory.count} detail={inventory.mirror.count===null?inventory.mirror.label:'Dosya mevcudiyeti'+(inventory.mirror.unknown?' · '+inventory.mirror.unknown+' bilinmiyor':'')} tone={inventory.mirror.tone}/>
   <InventoryCard icon="server" label="Uzak konum" value={inventory.offsite.count===null?'—':inventory.offsite.count+'/'+inventory.count} detail={inventory.offsite.count===null?inventory.offsite.label:'Dosya mevcudiyeti'+(inventory.offsite.unknown?' · '+inventory.offsite.unknown+' bilinmiyor':'')} tone={inventory.offsite.tone}/>
  </div>
  <div className="bc-toolbar" role="group" aria-label="Hızlı tarih filtreleri">{[[0,'Tüm tarihler'],[1,'Bugün'],[7,'Son 7 gün'],[30,'Son 30 gün']].map(([days,label])=>{const range=days?archiveDateRange(days):{from:'',to:''};return <button type="button" key={days} className="bc-action" aria-pressed={query.from===range.from&&query.to===range.to} onClick={()=>quick(days)}>{label}</button>;})}</div>
  <div className="bc-archive-filter" role="group" aria-label="Yedekleri süz">
   <label className="bc-filter-search"><span>Yedek ara</span><input type="search" value={query.search} onChange={e=>update('search',e.target.value)} placeholder="Tür, dosya adı veya tarih" maxLength={160}/></label>
   <label><span>Yedek türü</span><select value={query.type} onChange={e=>update('type',e.target.value)}>{archiveTypes.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label><span>Kopya durumu</span><select value={query.copies} onChange={e=>update('copies',e.target.value)}><option value="all">Tüm durumlar</option><option value="attention">Kontrol gerekli</option><option value="mirrorMissing">İkinci dosya eksik</option><option value="offsiteMissing">Uzak dosya eksik</option><option value="bothPresent">İki ek dosya mevcut</option></select></label>
   <label><span>Başlangıç tarihi</span><input type="text" inputMode="text" placeholder="GG.AA.YYYY" maxLength={10} value={toTurkishDay(query.from)} onChange={e=>update('from',fromTurkishDay(e.target.value))}/></label>
   <label><span>Bitiş tarihi</span><input type="text" inputMode="text" placeholder="GG.AA.YYYY" maxLength={10} value={toTurkishDay(query.to)} onChange={e=>update('to',fromTurkishDay(e.target.value))}/></label>
   <label><span>Sırala</span><select value={query.sort} onChange={e=>update('sort',e.target.value)}><option value="newest">En yeni önce</option><option value="oldest">En eski önce</option><option value="largest">En büyük önce</option><option value="smallest">En küçük önce</option></select></label>
   <button type="button" className="bc-action bc-reset-filter" disabled={!hasFilters} onClick={reset}>Filtreleri sıfırla</button>
  </div>
  <div className="bc-archive-list-heading"><div role="status"><strong>{filtered.rows.length} / {items.length} arşiv</strong><span className="bc-muted text-xs"> · Dosya zamanı, Türkiye saati</span></div><label className="bc-page-limit"><span>Sayfa başına</span><select value={limit} onChange={e=>{setLimit(Number(e.target.value));setPage(0);setExpanded(null);}}><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label></div>
  {filtered.error?<p role="alert" className="bc-feedback" data-tone="warn">{filtered.error}</p>:!pagination.rows.length?<div className="bc-archive-empty"><CenterIcon name="stock" size={32}/><h4 className="font-semibold">{items.length?'Eşleşen yedek bulunamadı':current?'Henüz yedek yok':'Arşiv bilgisi alınamadı'}</h4><p className="bc-muted text-sm">{items.length?'Tarih, tür veya kopya filtrelerini değiştirin.':current?'İlk şifreli arşivi üstteki Şimdi yedek al düğmesiyle oluşturabilirsiniz.':'Güncel envanter için sunucu durumunu yenileyin.'}</p>{items.length>0&&<button className="bc-action" type="button" onClick={reset}>Tüm yedekleri göster</button>}</div>:<>
   <div className="bc-archive-table-heading" aria-hidden="true"><span>Yedek / dosya zamanı</span><span>Boyut</span><span>Ek kopyalar</span><span>Birincil bütünlük kontrolü</span><span>İşlemler</span></div>
   <ul className="bc-archive-list" aria-label="Yedek dosyaları">{pagination.rows.map(item=>{
    const stored=item.verification;const serverResult=stored?archiveVerification(item,{name:item.name,documents:stored.documents,metadata:stored.metadata},stored.at):null;
    const result=visibleVerification(item,results?.[item.name]||serverResult,!current);
    const checking=busy==='verify'&&busyTarget===item.name;
    const locks=archiveActions({item,current,actionBusy:!!busy,storageBusy:data?.busy||recovery?.busy||recovery?.running,recoveryBusy:recovery?.busy||recovery?.running,canRecover});
    const open=expanded===item.name;
    return <li key={item.name} className={'bc-archive-row'+(open?' bc-row-open':'')}>
     <div className="bc-archive-row-main">
      <div className="bc-archive-name"><span className="bc-task-icon bc-archive-kind" data-kind={backupKind(item.name)}><CenterIcon name="stock" size={20}/></span><div className="min-w-0"><h4 className="font-semibold text-sm">{backupLabel(item.name)}</h4><p className="bc-muted text-xs mt-1">{dateLabel(item.at)}</p><button type="button" className="bc-link" aria-expanded={open} aria-controls={'archive-detail-'+item.name} onClick={()=>setExpanded(open?null:item.name)}>{open?'Ayrıntıyı kapat':'Dosya ayrıntıları'}<CenterIcon name="chevron" size={14} className={open?'bc-chevron-open':''}/></button></div></div>
      <div className="bc-archive-size"><span className="bc-mobile-label">Boyut</span><span className="font-semibold text-sm">{sizeLabel(item.bytes)}</span></div>
      <div className="bc-archive-copies"><span className="bc-mobile-label">Ek kopyalar</span><CopyLine label="İkinci" copy={archiveCopy(state.mirrorState,item.copyPresent,state.stale)}/><CopyLine label="Uzak" copy={archiveCopy(state.offsiteState,item.offsitePresent,state.stale)}/></div>
      <div className="bc-archive-verification"><span className="bc-mobile-label">Birincil bütünlük kontrolü</span><Verification result={result} checking={checking} current={current}/></div>
      <div className="bc-archive-actions">
       <Action icon="quality" label={'Bütünlüğü kontrol et: '+item.name} disabled={!locks.verify} onClick={()=>onVerify(item.name)}>{checking?'Kontrol ediliyor…':'Doğrula'}</Action>
       <Action icon="download" label={'Şifreli yedeği indir: '+item.name} disabled={!locks.download} onClick={()=>onDownload(item.name)}>{busy==='download'&&busyTarget===item.name?'Hazırlanıyor…':'İndir'}</Action>
       {canRecover&&<Action icon="arrow" label={'Ayrı kurtarmaya seç: '+item.name} primary disabled={!locks.recover} onClick={()=>onSelect(item.name)}>Kurtarmaya seç</Action>}
      </div>
     </div>
     <div id={'archive-detail-'+item.name} hidden={!open}>{open&&<ArchiveDetails item={item} result={result} current={current} onCopy={onCopy} busy={!!busy}/>}</div>
    </li>;
   })}</ul>
   <div className="bc-archive-pager"><p className="bc-muted text-sm">{pagination.from}–{pagination.to} / {filtered.rows.length} · Sayfa {pagination.index+1}/{pagination.pages}</p><div><button type="button" className="bc-action" disabled={pagination.index===0} onClick={()=>movePage(pagination.index-1)}>Önceki</button><button type="button" className="bc-action" disabled={pagination.index+1>=pagination.pages} onClick={()=>movePage(pagination.index+1)}>Sonraki</button></div></div>
  </>}
  <div className="bc-archive-note"><CenterIcon name="help" size={19}/><p><strong>Dosya varlığı ≠ bütünlük ≠ kurtarma.</strong> Doğrula birincil şifreli arşivi kontrol eder. İndir şifreli dosyayı tarayıcıya iletir. Kurtarmaya seç yalnızca ilgili dosyayı ayrı kurtarma ekranına taşır; aktif ERP'yi değiştirmez.</p></div>
 </div>;
}
