import { useEffect,useRef,useState } from 'react';
import { getSettings,updateSettings } from '../api.js';
import { commandKeys } from '../../../lib/api.js';
// Ayarların ekrandaki adı ve ne yaptığı; sınırlar ve varsayılan sunucudan gelir (backend core/app-settings.js).
const GROUPS=[
 ['Uyarılar kaç gün önceden çıksın?','gün',[
  ['work_order_due_days','İş emri termini','Termine bu kadar gün kalınca zilde uyarı çıkar, listede tarih renklenir.'],
  ['maintenance_due_days','Tezgâh bakımı','Bakım planı "Yaklaşıyor" görünür.'],
  ['calibration_due_days','Kalibrasyon','Ölçüm aleti "Süresi yaklaşıyor" görünür, zilde uyarı çıkar.'],
  ['supplier_document_days','Tedarikçi belgesi ve proses onayı','Belge veya onay "Süresi yaklaşıyor" görünür, zilde uyarı çıkar.'],
  ['skill_due_days','Personel yetkinliği','Yetkinlik "Süresi yaklaşıyor" görünür.'],
  ['training_due_days','Eğitim tekrarı','Kişinin eğitimi "Süresi yaklaşıyor" görünür, zilde uyarı çıkar.'],
  ['audit_due_days','Denetim','Planlanan denetim Kalite ana ekranında bekleyen iş olarak görünür.'],
 ]],
 ['Kritik ölçü','parça',[
  ['critical_measure_interval','Kaç parçada bir ölçülsün?','Balon listesinde ve iş emrinde sıklığı yazılmayan kritik ölçüde bu sayı kullanılır. Kaydedilmiş iş emirleri değişmez.'],
 ]],
 ['Müşteri şikâyeti','gün',[
  ['complaint_response_days','Kaç günde cevap verilsin?','Yeni şikâyette son cevap günü bu süreyle önerilir; kayıtta değiştirilebilir.'],
  ['complaint_due_days','Kaç gün önceden uyarılsın?','Son cevap gününe bu kadar gün kalınca zilde uyarı çıkar.'],
 ]],
 ['Eğitim','gün',[
  ['training_evaluation_days','Eğitim ne zaman değerlendirilsin?','Eğitimden bu kadar gün sonra "işe yaradı mı?" değerlendirmesi istenir.'],
 ]],
 ['Güvenlik','deneme',[
  ['staff_pin_attempts','Atölye PIN\'i','Art arda bu kadar yanlış girişten sonra kişinin PIN\'i kilitlenir.'],
 ]],
];
const time=value=>new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'});
// Sistem ayarları (K-139).
export default function SettingsPage({canUpdate,onSessionExpired}) {
 const [items,setItems]=useState(null),[values,setValues]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const show=data=>{setItems(Object.fromEntries(data.items.map(item=>[item.key,item])));setValues(Object.fromEntries(data.items.map(item=>[item.key,String(item.value)])));};
 const failed=e=>{if(e.status===401) onSessionExpired();else setError(e.message);};
 async function load() {
  try {show(await getSettings());}catch(e){failed(e);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 const changed=items?Object.values(items).filter(item=>values[item.key]!==String(item.value)):[];
 async function submit(event) {
  event.preventDefault();if(busy||!changed.length)return;
  const body={items:changed.map(item=>({key:item.key,value:Number(values[item.key]),version:item.version}))};
  setBusy(true);setError('');setNotice('');
  try {show(await updateSettings(body,keys.current.keyFor(body)));keys.current.reset();setNotice('Ayarlar kaydedildi, hemen geçerli.');}
  catch(e){failed(e);if(e.code==='VERSION_CONFLICT') await load();}
  finally{setBusy(false);}
 }
 return <section aria-labelledby="settings-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="settings-title" className="font-semibold">Sistem ayarları</h2>
  <p className="mt-2 text-sm text-slate-500">Değişiklik bütün kullanıcılar için geçerlidir ve denetim kaydına yazılır.</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
  {!items?!error&&<p className="mt-4 text-sm text-slate-500">Ayarlar getiriliyor…</p>:<form onSubmit={submit} className="mt-6 space-y-8">
   {GROUPS.map(([title,unit,rows])=><fieldset key={title}><legend className="text-sm font-semibold">{title}</legend>
    <div className="mt-2 divide-y divide-stone-200">{rows.filter(([key])=>items[key]).map(([key,label,help])=>{const item=items[key];
     return <div key={key} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
      <div className="min-w-60 flex-1"><label htmlFor={'setting-'+key} className="text-sm font-medium">{label}</label>
       <p id={'setting-help-'+key} className="text-xs text-slate-500">{help} {item.min}–{item.max} arası; varsayılan {item.default}.
        {item.updated_at&&` Son değişiklik: ${item.updated_by??'—'}, ${time(item.updated_at)}.`}</p></div>
      <div className="flex w-36 items-center gap-2"><input id={'setting-'+key} aria-describedby={'setting-help-'+key} className="field w-20" type="number" inputMode="numeric" required step={1} min={item.min} max={item.max}
       value={values[key]} disabled={busy||!canUpdate} onChange={e=>{setNotice('');setValues({...values,[key]:e.target.value});}}/><span className="text-sm text-slate-500">{unit}</span></div>
     </div>;})}</div></fieldset>)}
   {canUpdate&&<button className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy||!changed.length}>{busy?'Kaydediliyor…':'Kaydet'}</button>}
  </form>}
 </section>;
}
