import {useState,useRef} from 'react';
import {submitManaged} from './managed-client.js';
const button='bc-action';
export default function ManagedRollback({state,locked,onSessionExpired,onBusy}){
 const [reviewed,setReviewed]=useState(false),[open,setOpen]=useState(false),[password,setPassword]=useState(''),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const inFlight=useRef(false);
 if(!state?.enabled||!state.previousDatabase)return null;
 if(!state.managed)return <p className="text-xs">Önceki sisteme geri dönüş için yetkili yerel sistem yöneticisine başvurun.</p>;
 async function submit(e){
  e.preventDefault();if(inFlight.current||locked||!reviewed||!confirmed||!password)return;
  inFlight.current=true;setBusy(true);onBusy?.(true);setError('');
  const body={confirmed:true,lossAccepted:true,generation:state.generation,password};setPassword('');
  try{await submitManaged('/backups/recovery/managed-rollback',body);setOpen(false);setConfirmed(false);setReviewed(false);}
  catch(e){if(e.status===401)onSessionExpired?.();else setError(e.message);}
  finally{inFlight.current=false;setBusy(false);onBusy?.(false);}
 }
 return <div className="bc-guide-box bc-confirm">
  <p className="font-medium">Önceki ERP sistemine geri dön</p>
  <p className="text-xs">Şu anki sistemin güvenlik yedeği doğrulanır. Önceki veritabanı devreye alınır. Yeni kayıtlar birleştirilmez; e-posta karantinası devam eder. Diğer kullanıcıların çalışmalarını kaydedip çıkmalarını sağlayın.</p>
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  {!open?<button type="button" className={button} disabled={locked||busy||state.phase!=='ready'} onClick={()=>setOpen(true)}>Geri dönüşü hazırla</button>:<form onSubmit={submit} className="bc-stack"><label className="bc-check"><input type="checkbox" checked={reviewed} disabled={busy||locked} onChange={e=>setReviewed(e.target.checked)}/>Dönülecek önceki sistemi kontrol ettim. Kullanıcıların açık çalışmalarını kaydedip çıkmasını sağladım.</label>
   <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>Bakım kesintisini ve yeni kayıtların birleştirilmeyeceğini anladım.</label>
   <label className="block">ERP hesap parolanız<input type="password" autoComplete="current-password" maxLength={128} className="field mt-1" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
   <div className="flex flex-wrap gap-2"><button type="submit" className={button+' bc-critical-action'} disabled={locked||busy||!reviewed||!confirmed||!password}>Güvenli geri dönüşü başlat</button><button type="button" className={button} disabled={busy} onClick={()=>{setOpen(false);setPassword('');setConfirmed(false);setReviewed(false);}}>Vazgeç</button></div>
  </form>}
 </div>;
}
