// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Firma profili istekleri.
import { getCompanyProfile,updateCompanyProfile,definitionApi } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Para birimleri.
const CURRENCIES=['TRY','USD','EUR'];
// Ortak sınıflar.
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
// Boş profil (ilk kayıt).
const EMPTY={version:0,legal_name:'',short_name:'',address:'',tax_office:'',tax_id:'',email:'',phone:'',form_code:'FRM-04',form_published_on:'',form_revision:'00',
 default_quote_notes:'',wo_form_code:'FRM-10',wo_form_published_on:'',wo_form_revision:'00',default_production_manager_id:'',default_quality_manager_id:'',
 default_planning_engineer_id:'',order_form_code:'',order_form_published_on:'',order_form_revision:'',bank_accounts:[]};
// Metin alanları (null → '') ve varsayılan sorumlu alanları.
const TEXT_FIELDS=['tax_office','tax_id','email','phone','form_code','form_published_on','form_revision','default_quote_notes','wo_form_code','wo_form_published_on','wo_form_revision',
 'default_production_manager_id','default_quality_manager_id','default_planning_engineer_id','order_form_code','order_form_published_on','order_form_revision'];
const DEFAULT_STAFF=[['default_production_manager_id','Üretim müdürü'],['default_quality_manager_id','Kalite müdürü'],['default_planning_engineer_id','Üretim planlama mühendisi']];
// Etiketli alan.
function Field({label,children,className=''}) {
 return <label className={'text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Sunucu kaydını forma çevirir (null → boş metin).
const toForm=item=>item?{...item,...Object.fromEntries(TEXT_FIELDS.map(key=>[key,item[key]??'']))}:EMPTY;
// Formu API gövdesine çevirir (boş → null).
const toBody=form=>({version:form.version,legal_name:form.legal_name,short_name:form.short_name,address:form.address,
 ...Object.fromEntries(TEXT_FIELDS.map(key=>[key,form[key]?.trim()?form[key]:null])),
 bank_accounts:form.bank_accounts.map(({id,currency,bank_name,branch,iban})=>({...(id?{id}:{}),currency,bank_name,branch:branch||null,iban}))});
// Firma bilgileri ekranı: teklif çıktısındaki yüklenici bilgileri ve para birimi başına banka hesabı.
export default function CompanyProfilePage({canUpdate,canReadStaff=false,onSessionExpired}) {
 const [form,setForm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 // Yükleme.
 async function load() {
  setError('');
  try {setForm(toForm((await getCompanyProfile()).item));}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 // Varsayılan sorumlular için personel listesi (personel okuma izni varsa).
 const [staff,setStaff]=useState([]);
 useEffect(()=>{load();if(canReadStaff) definitionApi('/users/staff').list().then(data=>setStaff(data.items)).catch(()=>setStaff([]));},[]);// ilk yükleme
 // Kaydetme.
 async function submit(event) {
  event.preventDefault();if(busy)return;
  const body=toBody(form);setBusy(true);setError('');setNotice('');
  try {const result=await updateCompanyProfile(body,keys.current.keyFor(body));keys.current.reset();setForm(toForm(result.item));setNotice('Firma bilgileri kaydedildi.');}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 }
 if(!form) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-sm text-slate-500">{error||'Firma bilgileri getiriliyor…'}</p></section>;
 const disabled=busy||!canUpdate;
 const set=(key,value)=>setForm({...form,[key]:value});
 const setBank=(index,key,value)=>set('bank_accounts',form.bank_accounts.map((row,i)=>i===index?{...row,[key]:value}:row));
 const unused=CURRENCIES.filter(currency=>!form.bank_accounts.some(row=>row.currency===currency));
 return <section aria-labelledby="company-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="company-title" className="font-semibold">Firma bilgileri</h2>
  <p className="mt-2 text-sm text-slate-500">Teklif formunda "Yüklenici firma bilgileri" olarak basılır. Teklif gönderildiğinde o anki bilgiler teklife kopyalanır; sonradan yapılan değişiklik gönderilmiş teklifleri etkilemez.</p>
  <form onSubmit={submit} className="mt-6 space-y-6">
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="Ticari unvan" className="lg:col-span-2"><input className="field" value={form.legal_name} maxLength={200} required disabled={disabled} onChange={e=>set('legal_name',e.target.value)}/></Field>
    <Field label="Form başlığındaki ad" className="lg:col-span-2"><input className="field" value={form.short_name} maxLength={100} required disabled={disabled} onChange={e=>set('short_name',e.target.value)}/></Field>
    <Field label="Adres" className="sm:col-span-2 lg:col-span-4"><textarea className="field" rows={2} value={form.address} maxLength={500} required disabled={disabled} onChange={e=>set('address',e.target.value)}/></Field>
    <Field label="Vergi dairesi"><input className="field" value={form.tax_office} maxLength={100} disabled={disabled} onChange={e=>set('tax_office',e.target.value)}/></Field>
    <Field label="Vergi no"><input className="field" value={form.tax_id} maxLength={40} disabled={disabled} onChange={e=>set('tax_id',e.target.value)}/></Field>
    <Field label="E-posta"><input className="field" type="email" value={form.email} maxLength={254} disabled={disabled} onChange={e=>set('email',e.target.value)}/></Field>
    <Field label="Telefon"><input className="field" value={form.phone} maxLength={30} disabled={disabled} onChange={e=>set('phone',e.target.value)}/></Field>
   </div>
   <fieldset className="grid gap-4 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Form kontrol bilgisi</legend>
    <Field label="Form kodu"><input className="field" value={form.form_code} maxLength={30} disabled={disabled} onChange={e=>set('form_code',e.target.value)}/></Field>
    <Field label="Yayın tarihi"><input className="field" type="date" value={form.form_published_on} disabled={disabled} onChange={e=>set('form_published_on',e.target.value)}/></Field>
    <Field label="Form revizyonu"><input className="field" value={form.form_revision} maxLength={30} disabled={disabled} onChange={e=>set('form_revision',e.target.value)}/></Field>
   </fieldset>
   <fieldset className="grid gap-4 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Sipariş formu (müşteriye sipariş onayı) kontrol bilgisi</legend>
    <Field label="Form kodu"><input className="field" value={form.order_form_code} maxLength={30} disabled={disabled} onChange={e=>set('order_form_code',e.target.value)}/></Field>
    <Field label="Yayın tarihi"><input className="field" type="date" value={form.order_form_published_on} disabled={disabled} onChange={e=>set('order_form_published_on',e.target.value)}/></Field>
    <Field label="Form revizyonu"><input className="field" value={form.order_form_revision} maxLength={30} disabled={disabled} onChange={e=>set('order_form_revision',e.target.value)}/></Field>
   </fieldset>
   <fieldset className="grid gap-4 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">İş emri formu (FRM-10) kontrol bilgisi ve varsayılan sorumlular</legend>
    <Field label="Form kodu"><input className="field" value={form.wo_form_code} maxLength={30} disabled={disabled} onChange={e=>set('wo_form_code',e.target.value)}/></Field>
    <Field label="Yayın tarihi"><input className="field" type="date" value={form.wo_form_published_on} disabled={disabled} onChange={e=>set('wo_form_published_on',e.target.value)}/></Field>
    <Field label="Form revizyonu"><input className="field" value={form.wo_form_revision} maxLength={30} disabled={disabled} onChange={e=>set('wo_form_revision',e.target.value)}/></Field>
    {DEFAULT_STAFF.map(([key,label])=><Field key={key} label={label}><select className="field" value={form[key]} disabled={disabled||!canReadStaff} onChange={e=>set(key,e.target.value)}>
     <option value="">—</option>{staff.filter(row=>row.active||row.id===form[key]).map(row=><option key={row.id} value={row.id}>{row.full_name} ({row.job_title_name})</option>)}
     {form[key]&&!staff.some(row=>row.id===form[key])&&<option value={form[key]}>Kayıtlı personel</option>}</select></Field>)}
    <p className="text-xs text-slate-500 sm:col-span-3">Sorumlular yeni iş emrinin kapağına varsayılan olarak gelir; iş emrinde değiştirilebilir. Personel "Tanımlar → Personel" bölümünden eklenir.</p>
   </fieldset>
   <Field label="Tekliflerde varsayılan ek bilgi" className="block"><textarea className="field" rows={4} value={form.default_quote_notes} maxLength={4000} disabled={disabled} onChange={e=>set('default_quote_notes',e.target.value)}/>
    <span className="mt-1 block text-xs text-slate-500">Yeni teklif açılırken "Ek bilgi" alanına kopyalanır; teklifte düzenlenebilir.</span></Field>
   <fieldset className="space-y-3"><legend className="text-sm font-semibold">Banka hesapları (para birimi başına bir hesap)</legend>
    {!form.bank_accounts.length&&<p className="text-sm text-slate-500">Hesap yok. Teklif, para biriminin hesabı tanımlı değilse gönderilemez.</p>}
    {form.bank_accounts.map((row,index)=><div key={row.id||'new-'+index} className="grid gap-3 rounded-lg border border-stone-200 p-3 sm:grid-cols-6">
     <Field label="Para birimi"><select className="field" value={row.currency} disabled={disabled} onChange={e=>setBank(index,'currency',e.target.value)}>
      {CURRENCIES.filter(currency=>currency===row.currency||unused.includes(currency)).map(currency=><option key={currency}>{currency}</option>)}</select></Field>
     <Field label="Banka"><input className="field" value={row.bank_name} maxLength={100} required disabled={disabled} onChange={e=>setBank(index,'bank_name',e.target.value)}/></Field>
     <Field label="Şube"><input className="field" value={row.branch||''} maxLength={100} disabled={disabled} onChange={e=>setBank(index,'branch',e.target.value)}/></Field>
     <Field label="IBAN" className="sm:col-span-2"><input className="field font-mono" value={row.iban} maxLength={42} required disabled={disabled} onChange={e=>setBank(index,'iban',e.target.value.toUpperCase())}/></Field>
     <div className="flex items-end"><button type="button" className={ghost} disabled={disabled} onClick={()=>set('bank_accounts',form.bank_accounts.filter((_,i)=>i!==index))}>Kaldır</button></div>
    </div>)}
    {canUpdate&&unused.length>0&&<button type="button" className={ghost} disabled={busy} onClick={()=>set('bank_accounts',[...form.bank_accounts,{currency:unused[0],bank_name:'',branch:'',iban:''}])}>+ Hesap ekle</button>}
   </fieldset>
   {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
   {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
   {canUpdate&&<button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button>}
  </form>
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — "Firma bilgileri" ekranı (Adım 08; Adım 10'da iş emri formu bilgisi ve varsayılan sorumlular).
 * Teklif çıktısındaki yüklenici bilgilerini, form kontrol bilgisini (FRM-04, yayın tarihi, revizyon), varsayılan ek bilgi
 * metnini ve para birimi başına banka hesabını düzenler. İlk kayıt version 0 ile yapılır. Kayıt tam belgedir; banka
 * hesapları tam liste olarak gönderilir. IBAN sunucuda mod-97 ile denetlenir. Asıl yetki backend'dedir.
 */
