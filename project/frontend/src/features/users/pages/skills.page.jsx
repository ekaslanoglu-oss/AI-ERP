// Personel yetkinlikleri (K-117): personel × tezgâh grubu, seviye, geçerlilik. Atölyede yalnız uyarı; liste süre takibi yapar.
import { useEffect, useRef, useState } from 'react';
import { api,commandKeys } from '../../../lib/api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const day=value=>value?value.split('-').reverse().join('.'):'Süresiz';
const LEVELS={training:'Eğitimde',qualified:'Yetkin',trainer:'Eğitmen'};
const STATE={valid:['Geçerli','bg-emerald-100 text-emerald-800'],expiring:['Süresi yaklaşıyor','bg-amber-100 text-amber-800'],expired:['Süresi geçti','bg-red-100 text-red-800'],
 revoked:['Geri alındı','bg-stone-200 text-stone-600']};
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const blank={staff_id:'',machine_group_id:'',level:'qualified',valid_until:'',notes:''};
export default function SkillsPage({user,onSessionExpired}) {
 const manage=user.permissions.includes('users.skills.manage');
 const [state,setState]=useState('active'),[q,setQ]=useState(''),[items,setItems]=useState(null),[form,setForm]=useState(null),[lists,setLists]=useState({staff:[],groups:[]});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 async function load(value=state) {
  setBusy(true);setError('');
  try{setItems((await api('/users/skills?limit=100&state='+value+(q.trim()?'&q='+encodeURIComponent(q.trim()):''))).items);}catch(e){fail(e);}finally{setBusy(false);}
 }
 useEffect(()=>{
  load();
  if(manage)Promise.all([api('/users/staff').catch(()=>({items:[]})),api('/settings/machine-groups').catch(()=>({items:[]}))])
   .then(([staff,groups])=>setLists({staff:staff.items.filter(x=>x.active),groups:groups.items.filter(x=>x.active)}));
 },[]);// ilk yükleme
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try{await work();keys.current.reset();setNotice(message);setForm(null);await load();}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT')load();}
  finally{setBusy(false);}
 }
 const post=(path,body)=>api('/users/skills'+path,{method:'POST',body,idempotencyKey:keys.current.keyFor({path,body})});
 function submit(e) {
  e.preventDefault();
  const common={level:form.level,valid_until:form.valid_until||null,notes:form.notes.trim()||null};
  if(form.mode==='create') run(()=>post('',{staff_id:form.staff_id,machine_group_id:form.machine_group_id,...common}),'Yetkinlik eklendi.');
  else if(form.mode==='edit') run(()=>post('/'+form.id+'/actions/update',{version:form.version,...common}),'Yetkinlik güncellendi.');
  else run(()=>post('/'+form.id+'/actions/revoke',{version:form.version,reason:form.reason}),'Yetkinlik geri alındı.');
 }
 const set=(key,value)=>setForm({...form,[key]:value});
 return <section aria-labelledby="skills-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="skills-title" className="font-semibold">Personel yetkinlikleri</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Personelin hangi tezgâh grubunda çalışabileceği ve geçerlilik tarihi. Atölyede talaşlı adımda yetkinliği olmayan, eğitimde olan
     veya süresi geçmiş kişi seçilince uyarı görünür; işlem durmaz. Süresi dolmak üzere olanlar "Süresi yaklaşıyor" olarak listelenir; kaç gün kala olacağı Sistem ayarları ekranındadır.</p></div>
   {manage&&!form&&<button type="button" className={button} onClick={()=>{setForm({mode:'create',...blank});setNotice('');}}>+ Yetkinlik</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {form&&<form className="mt-6 grid max-w-3xl gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-2" onSubmit={submit}>
   {form.mode==='create'&&<>
    <Field label="Personel"><select className="field" required value={form.staff_id} onChange={e=>set('staff_id',e.target.value)}>
     <option value="">Seçin…</option>{lists.staff.map(s=><option key={s.id} value={s.id}>{s.full_name}{s.employee_no?' ('+s.employee_no+')':''}</option>)}</select></Field>
    <Field label="Tezgâh grubu"><select className="field" required value={form.machine_group_id} onChange={e=>set('machine_group_id',e.target.value)}>
     <option value="">Seçin…</option>{lists.groups.map(g=><option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}</select></Field></>}
   {form.mode!=='revoke'?<>
    {form.mode==='edit'&&<p className="text-sm sm:col-span-2">{form.label}</p>}
    <Field label="Seviye"><select className="field" value={form.level} onChange={e=>set('level',e.target.value)}>
     {Object.entries(LEVELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
    <Field label="Geçerlilik (boş = süresiz)"><input type="date" className="field" value={form.valid_until} onChange={e=>set('valid_until',e.target.value)}/></Field>
    <Field label="Not (eğitim / sertifika)" className="sm:col-span-2"><input className="field" maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field></>
   :<><p className="text-sm sm:col-span-2">{form.label}</p>
    <Field label="Geri alma gerekçesi" className="sm:col-span-2"><input className="field" required maxLength={1000} value={form.reason} onChange={e=>set('reason',e.target.value)}/></Field></>}
   <div className="flex gap-2 sm:col-span-2"><button className={button} disabled={busy}>{form.mode==='revoke'?'Geri al':'Kaydet'}</button>
    <button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
  <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();load();}}>
   <Field label="Durum"><select className="field !py-2" value={state} onChange={e=>{setState(e.target.value);load(e.target.value);}}>
    <option value="active">Etkin</option><option value="expiring">Süresi yaklaşan</option><option value="expired">Süresi geçen</option><option value="revoked">Geri alınan</option><option value="all">Hepsi</option></select></Field>
   <Field label="Ara (personel, sicil, tezgâh grubu)" className="min-w-[16rem] flex-1"><input className="field" maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/></Field>
   <button className={button} disabled={busy}>Ara</button></form>
  {!items&&<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>}
  {items&&!items.length&&<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Kayıt yok.</p>}
  {items?.length>0&&<div className="mt-4 overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead><tr className="text-xs text-slate-500">
   {['Personel','Görev','Tezgâh grubu','Seviye','Geçerlilik','Durum','Not',''].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
   <tbody>{items.map(k=>{const label=k.staff.full_name+' · '+k.machine_group.code+' '+k.machine_group.name;
    return <tr key={k.id} className="border-t border-stone-100">
    <td className="p-2">{k.staff.full_name}{!k.staff.active&&' (pasif)'}</td><td className="p-2">{k.staff.job_title_name}</td><td className="p-2">{k.machine_group.code} · {k.machine_group.name}</td>
    <td className="p-2">{LEVELS[k.level]}</td><td className="p-2">{day(k.valid_until)}</td>
    <td className="p-2"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold '+STATE[k.state][1]}>{STATE[k.state][0]}</span></td>
    <td className="max-w-xs truncate p-2" title={k.revoke_reason??k.notes??''}>{k.revoke_reason??k.notes??'—'}</td>
    <td className="p-2">{manage&&k.state!=='revoked'&&!form&&<span className="flex gap-2">
     <button type="button" className={ghost} onClick={()=>setForm({mode:'edit',id:k.id,version:k.version,label,level:k.level,valid_until:k.valid_until??'',notes:k.notes??''})}>Düzenle</button>
     <button type="button" className={ghost} onClick={()=>setForm({mode:'revoke',id:k.id,version:k.version,label,reason:''})}>Geri al</button></span>}</td>
   </tr>;})}</tbody></table></div>}
 </section>;
}
