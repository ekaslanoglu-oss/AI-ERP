import {useState,useRef} from 'react';
import {api} from '../../lib/api.js';
import {submitManaged} from './managed-client.js';
import {dateLabel} from './backup-view.js';
const button='bc-action';
export default function ActiveRestore({job,state,locked,onSessionExpired,onBusy}){
 const [open,setOpen]=useState(false),[password,setPassword]=useState(''),[confirmed,setConfirmed]=useState(false),[reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[ticket,setTicket]=useState(null),[error,setError]=useState('');

 const inFlight=useRef(false);
 async function approve(e){e.preventDefault();if(!reviewed||!confirmed||!password||busy||inFlight.current||locked)return;inFlight.current=true;setBusy(true);onBusy?.(true);setError('');const body={confirmed:true,lossAccepted:true,password};setPassword('');try{if(state.managed){await submitManaged('/backups/recovery/jobs/'+job.id+'/managed-activate',{...body,generation:state.generation});setOpen(false);setConfirmed(false);setReviewed(false);return;}const t=await api('/backups/recovery/jobs/'+job.id+'/activation-approval',{method:'POST',body,noRetry:true});setTicket(t);setOpen(false);setConfirmed(false);setReviewed(false);}catch(e){if(e.status===401)onSessionExpired?.();else setError(e.message||'Onay oluşturulamadı.');}finally{inFlight.current=false;setBusy(false);onBusy?.(false);}}
 if(!state?.enabled)return <p className="text-xs font-medium text-amber-900">{state?'Aktif sisteme geçiş bu kurulumda etkin değil.':'Aktif geçiş durumu doğrulanamadı.'} Ayrı çalışma alanı aktif ERP'yi değiştirmez.{error?' '+error:''}</p>;
 return <section className="bc-guide-box bc-confirm" aria-label="Aktif ERP geri yükleme">
  <h6 className="font-semibold">Aktif ERP’ye güvenli geçiş {state.managed?'':'· Yerel yönetici işlemi'}</h6>
  <p className="text-xs">Aktif nesil: {state.generation} · {state.activeDatabase} {state.previousDatabase?'· Önceki sistem korunuyor: '+state.previousDatabase:''}</p>
  {state.quarantine&&<p className="text-xs font-medium">E-posta ve otomatik olay teslimleri mutabakat yapılana kadar kapalıdır.</p>}
  {state.last?.safety&&<p className="text-xs break-all">Son geçiş güvenlik yedeği: {state.last.safety}</p>}
  <p className="text-xs">Onay yalnız bu kurtarma kaydını yetkilendirir. Test çalışma alanındaki yeni kayıtlar taşınmaz. {state.managed?'Yerel hizmet yöneticisi ERP’yi bakıma alır, güvenlik yedeğini ayrı ortamda doğrular ve ERP’yi aynı adreste yeniden açar.':'Yönetici ERP hizmetini durdurur, ikinci kopyalı güvenlik yedeğini doğrular ve yeni veritabanı ile belge dizinini aynı ERP adresinde devreye alır.'} Yedek sonrası değişiklikler yeni ortamda bulunmayabilir. Diğer kullanıcıların çalışmalarını kaydedip çıkmalarını sağlayın.</p>
  <p className="text-xs">{job.result.metadata?'Yedekleme başlangıcı: '+dateLabel(job.result.metadata.startedAt):'Eski arşiv: doğrulanmış oluşturulma tarihi yok; yedek anındaki kayıtları mutlaka kontrol edin.'}</p>
  {job.result.metadata?.pointInTime&&<p className="text-xs font-semibold">PITR hedefi: {dateLabel(job.result.metadata.pointInTime.targetAt)}. Yedek dosyasının üretildiği saat hedef saat değildir. Belge zaman uyumu ve iş verileri yetkili yönetici tarafından ayrıca doğrulanmalıdır.</p>}
  {job.workspace?.running&&<p className="text-xs">Geçiş öncesinde ayrı çalışma alanını kapatın.</p>}
  {error&&<p role="alert" className="text-red-700 text-xs">{error}</p>}
  {ticket?<div className="rounded border border-amber-300 p-2 text-xs space-y-1"><p className="font-medium">Geçiş onayı oluşturuldu; henüz sistem değişmedi.</p><p>Geçerlilik: {dateLabel(ticket.expiresAt)}</p><p>Yerel sistem yöneticisine şu tek kullanımlık nesil onayını verin:</p><code className="block break-all select-all">{ticket.id}</code><p className="font-medium">npm.cmd run restore:active -- activate {ticket.id}</p><button type="button" className={button} onClick={()=>setTicket(null)}>Kapat</button></div>:!open?<button type="button" className={button} disabled={locked||busy||job.workspace?.running||state.phase!=='ready'||job.result.unknownMigrations!==0} onClick={()=>setOpen(true)}>{state.managed?'Aktif ERP’ye geri yükle':'Aktif geçişi yetkilendir'}</button>:<form className="bc-stack" onSubmit={approve}><label className="bc-check"><input type="checkbox" checked={reviewed} disabled={busy||locked} onChange={e=>setReviewed(e.target.checked)}/>Seçilen kurtarma kaydının iş verilerini, belge zamanını ve sürüm uyumunu inceledim. Diğer kullanıcıların çalışmalarını kaydedip çıkmasını sağladım.</label>
   <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Yedekten sonraki değişikliklerin yeni aktif sistemde bulunmayabileceğini, test kayıtlarının birleştirilmeyeceğini ve geçişin bakım kesintisi gerektirdiğini anladım.</label>
   <label className="block text-xs">ERP hesap parolanız<input type="password" autoComplete="current-password" maxLength={128} className="field mt-1" value={password} onChange={e=>setPassword(e.target.value)}/></label>
   <div className="bc-toolbar"><button className={button+' bc-critical-action'} disabled={!reviewed||!confirmed||!password||locked||busy} type="submit">{state.managed?'Güvenli geçişi başlat':'Geçiş onayı oluştur'}</button><button className={button} type="button" disabled={busy} onClick={()=>{setPassword('');setConfirmed(false);setReviewed(false);setOpen(false);}}>Vazgeç</button></div>
  </form>}
 </section>;
}
