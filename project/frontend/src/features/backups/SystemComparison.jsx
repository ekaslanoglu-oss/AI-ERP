import {CompareCounts} from './PremiumVisuals.jsx';
import {useState,useRef} from 'react';
import {api} from '../../lib/api.js';
import {dateLabel} from './backup-view.js';
import {Information,Tone} from './center-ui.jsx';
export default function SystemComparison({job,locked,onSessionExpired}){
 const [observed,setObserved]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),pending=useRef(false);
 async function load(){if(locked||pending.current)return;pending.current=true;setBusy(true);setObserved(null);setError('');try{
  const r=await api('/backups/recovery/jobs/'+job.id+'/compare',{noRetry:true});
  if(!Array.isArray(r?.rows)||r.observational!==true)throw Error('Sistem karşılaştırması doğrulanamadı.');
  setObserved(r);
 }catch(e){if(e.status===401)onSessionExpired?.();else setError(e.message||'Karşılaştırma alınamadı.');}finally{pending.current=false;setBusy(false);}}
 return <div className="bc-guide-box bc-stack"><div className="bc-section-heading"><h5 className="font-semibold">Aktif ERP / hedef ERP</h5><button className="bc-action" type="button" disabled={locked||busy} onClick={load}>{busy?'Karşılaştırılıyor…':observed?'Karşılaştırmayı yenile':'Sistemleri karşılaştır'}</button></div>
 {error&&<p role="alert" className="bc-feedback" data-tone="warn">{error}</p>}{observed&&<><p className="bc-muted text-xs">Gözlem: {dateLabel(observed.at)} · Hedef: {dateLabel(observed.metadata?.startedAt)}</p><CompareCounts rows={observed.rows}/><div className="bc-table-scroll"><table className="bc-data-table"><thead><tr><th>İş grubu</th><th>Aktif</th><th>Hedef</th><th>Fark</th></tr></thead><tbody>{observed.rows.map(r=><tr key={r.key}><td>{r.label}</td><td>{r.active??'—'}</td><td>{r.target??'—'}</td><td>{/^\d+$/.test(r.active)&&/^\d+$/.test(r.target)?(BigInt(r.target)-BigInt(r.active)).toString():'Bilinmiyor'}</td></tr>)}</tbody></table></div><Tone tone={observed.compatible?'ok':'warn'}>{observed.compatible?'Migration listesi uyumlu':'Sürüm farkı var'}</Tone><p className="bc-muted text-sm">Hedef yedekte {observed.documents} harici belge. Kayıt sayılarının eşitliği içeriklerin eşitliğini kanıtlamaz.</p></>}
 <Information title="Gözlem niteliğinde karşılaştırma" tone="warn">Aktif ERP'de yeni kayıtlar oluşabilir. Bu ekran geçişi başlatmaz; bakım sırasında backend kontrolleri ve güvenlik yedeği yeniden uygulanır.</Information></div>;
}
