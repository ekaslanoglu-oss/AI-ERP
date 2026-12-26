// Kalite → Eğitimler (K-140; AS9100 7.2, 7.3): eğitim planı ve kaydı, 30 gün sonra "işe yaradı mı?" değerlendirmesi, kişi durumu, konu listesi.
// Belge (K-141): iç eğitimde yazdırılıp imzalanan katılım formunun yeri, dış eğitimde kişi başına sertifika.
import { useEffect,useRef,useState } from 'react';
import { api,commandKeys } from '../../../lib/api.js';
import logo from '../../../assets/admasol-logo.png';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const link='text-left text-teal-800 underline underline-offset-4';
const th='py-2 pr-3', td='py-2 pr-3';
const PATH='/users/trainings';
const CATEGORIES={technical:'Teknik',quality:'Kalite',safety:'İş güvenliği',awareness:'Farkındalık (politika, ürün güvenliği, etik)',other:'Diğer'};
const DELIVERY={internal:'İç eğitim (firmada, imzalı katılım formu)',external:'Dış eğitim (sertifika verilir)'};
const STATUS={planned:'Planlandı',completed:'Yapıldı',cancelled:'İptal'};
const FILTERS={open:'Açık (planlanan, değerlendirilecek)',evaluation:'Değerlendirme bekleyen',documents:'Belgesi eksik',planned:'Planlanan',completed:'Yapılan',cancelled:'İptal edilen',all:'Tümü'};
const STATES={missing:['Almadı','bg-red-100 text-red-800'],expired:['Süresi geçti','bg-red-100 text-red-800'],not_effective:['Etkili olmadı','bg-red-100 text-red-800'],
 expiring:['Süresi yaklaşıyor','bg-amber-100 text-amber-800'],valid:['Tamam','bg-emerald-100 text-emerald-800']};
const STATE_FILTERS={problem:'Dikkat isteyenler',...Object.fromEntries(Object.entries(STATES).map(([key,[label]])=>[key,label])),all:'Tümü'};
const day=value=>value?value.split('-').reverse().join('.'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const query=values=>'?'+new URLSearchParams(Object.entries(values).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));
const Badge=({state})=><span className={'whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+STATES[state][1]}>{STATES[state][0]}</span>;
const Alert=({text})=>text?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{text}</p>:null;
const Empty=({children})=><p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">{children}</p>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Komut: çalışıyor / hata durumu ve tekrar koruması. Başarılı sonuç done'a gider.
function useCommand(onSessionExpired) {
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 async function run(path,body,done) {
  if(busy) return;
  setBusy(true);setError('');
  try {const data=await api(PATH+path,{method:'POST',body,idempotencyKey:keys.current.keyFor({path,body})});keys.current.reset();await done(data);}
  catch(e){if(e.status===401) onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return {busy,error,run};
}
// Sayfalı liste: son istenen yanıt gösterilir.
function useList(path,filters,onSessionExpired) {
 const [page,setPage]=useState(null),[error,setError]=useState('');
 const ticket=useRef(0);
 async function load(offset=0,values=filters) {
  const mine=++ticket.current;
  try {const data=await api(PATH+path+query({...values,limit:50,offset}));if(mine===ticket.current){setPage(data);setError('');}}
  catch(e){if(mine!==ticket.current) return;if(e.status===401) onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>()=>{ticket.current++;},[]);
 return {page,error,load};
}
const Pager=({page,load})=>page&&page.total>page.limit?<div className="mt-5 flex items-center gap-3 text-sm">
 <button type="button" className={ghost} disabled={page.offset===0} onClick={()=>load(Math.max(page.offset-page.limit,0))}>Önceki</button>
 <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
 <button type="button" className={ghost} disabled={page.offset+page.limit>=page.total} onClick={()=>load(page.offset+page.limit)}>Sonraki</button></div>:null;

export default function TrainingsPage({user,initialId=null,onSessionExpired}) {
 const manage=user.permissions.includes('users.trainings.manage');
 const [tab,setTab]=useState('list'),[open,setOpen]=useState(initialId),[creating,setCreating]=useState(null),[options,setOptions]=useState(null),[error,setError]=useState('');
 async function loadOptions() {
  try {setOptions(await api(PATH+'/options'));setError('');}catch(e){if(e.status===401) onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{loadOptions();},[]);// ilk yükleme
 const box='rounded-2xl border border-stone-200 bg-white p-6';
 if(open) return <section className={box}><Detail key={open} id={open} manage={manage} options={options} onOpen={setOpen} onBack={()=>setOpen(null)} onSessionExpired={onSessionExpired}/></section>;
 if(creating) return <section className={box}><button type="button" className={ghost} onClick={()=>setCreating(null)}>← Eğitimler</button><h2 className="mt-4 font-semibold">Yeni eğitim</h2>
  {options&&<TrainingForm options={options} preset={creating} onTopicAdded={loadOptions} onCancel={()=>setCreating(null)} onSessionExpired={onSessionExpired} onDone={item=>{setCreating(null);setOpen(item.id);}}/>}</section>;
 return <section aria-labelledby="trainings-title" className={box}>
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="trainings-title" className="font-semibold">Eğitimler</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Kim, hangi eğitimi, ne zaman aldı ve işe yaradı mı? Eğitimi eksik olan kişi tablette uyarıyla görünür; işi durmaz.</p></div>
   {manage&&options&&<button type="button" className={button} onClick={()=>setCreating({})}>Yeni eğitim</button>}</div>
  <div className="mt-5 flex flex-wrap gap-2">{[['list','Eğitim listesi'],['people','Kişi durumu'],['topics','Konular']].map(([key,label])=>
   <button key={key} type="button" aria-pressed={tab===key} className={'rounded-lg border px-4 py-2 text-sm '+(tab===key?'border-teal-800 bg-teal-50 font-semibold text-teal-900':'border-stone-300 hover:bg-stone-50')} onClick={()=>setTab(key)}>{label}</button>)}</div>
  <Alert text={error}/>
  {tab==='list'&&<TrainingList topics={options?.topics??[]} onOpen={setOpen} onSessionExpired={onSessionExpired}/>}
  {tab==='people'&&<People topics={options?.topics??[]} manage={manage} onOpen={setOpen} onPlan={setCreating} onSessionExpired={onSessionExpired}/>}
  {tab==='topics'&&options&&<Topics topics={options.topics} manage={manage} onChanged={loadOptions} onSessionExpired={onSessionExpired}/>}
 </section>;
}

function Filters({filters,set,options,stateKey,placeholder,topics,onSubmit}) {
 return <form className="mt-5 grid gap-4 sm:grid-cols-6" onSubmit={e=>{e.preventDefault();onSubmit(filters);}}>
  <Field label={placeholder} className="sm:col-span-2"><input className="field" maxLength={100} value={filters.q} onChange={e=>set({...filters,q:e.target.value})}/></Field>
  <Field label="Durum" className="sm:col-span-2"><select className="field" value={filters[stateKey]} onChange={e=>{const next={...filters,[stateKey]:e.target.value};set(next);onSubmit(next);}}>
   {Object.entries(options).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
  <Field label="Konu"><select className="field" value={filters.topic_id} onChange={e=>{const next={...filters,topic_id:e.target.value};set(next);onSubmit(next);}}>
   <option value="">Hepsi</option>{topics.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
  <div className="flex items-end"><button className={button}>Listele</button></div></form>;
}

function TrainingList({topics,onOpen,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'open',topic_id:''});
 const {page,error,load}=useList('',filters,onSessionExpired);
 useEffect(()=>{load();},[]);// ilk yükleme
 return <><Filters filters={filters} set={setFilters} options={FILTERS} stateKey="status" placeholder="Ara (konu, kişi, eğitmen, no)" topics={topics} onSubmit={values=>load(0,values)}/>
  <Alert text={error}/>{page&&!page.items.length&&<Empty>Bu süzgeçte eğitim yok.</Empty>}
  {page?.items.length>0&&<div className="mt-5 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   {['No','Konu','Tarih','Eğitmen','Sorumlu','Kişi','Durum'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
   <tbody>{page.items.map(x=><tr key={x.id} className="border-b border-stone-100 align-top"><td className={td}><button type="button" className={link+' font-mono'} onClick={()=>onOpen(x.id)}>{x.number}</button></td>
    <td className={td}>{x.topic.name}</td><td className={td}>{day(x.held_on??x.planned_on)}</td><td className={td}>{x.trainer}</td><td className={td}>{x.responsible.name}</td>
    <td className={td}>{x.status==='completed'?`${x.counts.attended} / ${x.counts.invited}`:x.counts.invited}</td><td className={td}><Situation item={x}/></td></tr>)}</tbody></table></div>}
  <Pager page={page} load={load}/></>;
}
// Eğitimin durumu ve sıradaki iş.
function Situation({item}) {
 const note=item.late?['günü geçti','text-red-700']:item.evaluation_waiting?['değerlendirme bekliyor','text-red-700']:item.status==='completed'&&!item.evaluated?[day(item.evaluation_due_on)+' tarihinde değerlendirilecek','text-slate-500']
  :item.evaluated?[item.counts.not_effective?item.counts.not_effective+' kişide etkili olmadı':'etkili',item.counts.not_effective?'text-red-700':'text-emerald-700']:null;
 return <>{STATUS[item.status]}{note&&<span className={'block text-xs font-semibold '+note[1]}>{note[0]}</span>}{item.documents_missing&&<span className="block text-xs font-semibold text-amber-800">belge eksik</span>}</>;
}

function People({topics,manage,onOpen,onPlan,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',state:'problem',topic_id:''}),[picked,setPicked]=useState([]);
 const {page,error,load}=useList('/people',filters,onSessionExpired);
 const show=(offset,values)=>{setPicked([]);load(offset,values);};
 useEffect(()=>{load();},[]);// ilk yükleme
 const key=x=>x.staff_id+':'+x.topic_id, chosen=(page?.items??[]).filter(x=>picked.includes(key(x))), oneTopic=chosen.length>0&&chosen.every(x=>x.topic_id===chosen[0].topic_id);
 return <><Filters filters={filters} set={setFilters} options={STATE_FILTERS} stateKey="state" placeholder="Ara (kişi, sicil, konu)" topics={topics} onSubmit={values=>show(0,values)}/>
  <p className="mt-3 text-xs text-slate-500">Kişinin aldığı eğitimler ve herkesin alması gereken konular listelenir. Pasif personel ve pasif konu görünmez.</p>
  <Alert text={error}/>{page&&!page.items.length&&<Empty>{filters.state==='problem'?'Eksik ya da süresi yaklaşan eğitim yok.':'Bu süzgeçte kayıt yok.'}</Empty>}
  {chosen.length>0&&<div className="mt-4 flex flex-wrap items-center gap-3 text-sm"><button type="button" className={button} disabled={!oneTopic} onClick={()=>onPlan({topic_id:chosen[0].topic_id,staff_ids:chosen.map(x=>x.staff_id)})}>Seçilenlere eğitim planla ({chosen.length})</button>
   {!oneTopic&&<span className="text-amber-800">Bir eğitimde tek konu olur; aynı konudaki kişileri seçin.</span>}</div>}
  {page?.items.length>0&&<div className="mt-5 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   {manage&&<th className={th}><span className="sr-only">Seç</span></th>}{['Kişi','Görev','Konu','Son eğitim','Geçerlilik','Durum','Planlanan'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
   <tbody>{page.items.map(x=><tr key={key(x)} className="border-b border-stone-100">
    {manage&&<td className={td}><input type="checkbox" aria-label={`${x.full_name} · ${x.topic_name}`} checked={picked.includes(key(x))} onChange={e=>setPicked(list=>e.target.checked?[...list,key(x)]:list.filter(k=>k!==key(x)))}/></td>}
    <td className={td}>{x.full_name}</td><td className={td}>{x.job_title_name}</td><td className={td}>{x.topic_name}</td>
    <td className={td}>{x.training_id?<button type="button" className={link} onClick={()=>onOpen(x.training_id)}>{day(x.held_on)}</button>:'—'}</td><td className={td}>{x.valid_until?day(x.valid_until):x.training_id?'Süresiz':'—'}</td>
    <td className={td}><Badge state={x.state}/></td><td className={td}>{day(x.next_on)}</td></tr>)}</tbody></table></div>}
  <Pager page={page} load={show}/></>;
}

function Topics({topics,manage,onChanged,onSessionExpired}) {
 const [form,setForm]=useState(null);
 return <><p className="mt-5 max-w-3xl text-sm text-slate-500">Tekrar süresi yazılan konuda, süre yaklaşınca zilde uyarı çıkar. "Herkes almalı" işaretli konuyu almayan her personel eksik görünür (ör. kalite politikası, etik).</p>
  {manage&&!form&&<button type="button" className={button+' mt-4'} onClick={()=>setForm({})}>Yeni konu</button>}
  {form&&<TopicForm key={form.id??'new'} topic={form.id?form:null} onCancel={()=>setForm(null)} onSessionExpired={onSessionExpired} onDone={async()=>{await onChanged();setForm(null);}}/>}
  {!topics.length?<Empty>Henüz konu yok.</Empty>:<div className="mt-5 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   {['Konu','Tür','Tekrar','Kim almalı?','Durum',''].map((h,i)=><th key={i} className={th}>{h}</th>)}</tr></thead><tbody>{topics.map(t=><tr key={t.id} className="border-b border-stone-100">
    <td className={td}>{t.name}</td><td className={td}>{CATEGORIES[t.category]}</td><td className={td}>{t.repeat_months?t.repeat_months+' ayda bir':'Yok'}</td><td className={td}>{t.required_for_all?'Herkes':'Seçilenler'}</td>
    <td className={td}>{t.active?'Etkin':'Pasif'}</td><td className={td}>{manage&&!form&&<button type="button" className={ghost} onClick={()=>setForm(t)}>Düzenle</button>}</td></tr>)}</tbody></table></div>}</>;
}
function TopicForm({topic=null,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState({name:topic?.name??'',category:topic?.category??'technical',repeat:topic?.repeat_months?String(topic.repeat_months):'',required:topic?.required_for_all??false,active:topic?.active??true});
 const {busy,error,run}=useCommand(onSessionExpired), set=patch=>setForm(f=>({...f,...patch}));
 const submit=e=>{e.preventDefault();e.stopPropagation();
  const body={name:form.name.trim(),category:form.category,repeat_months:form.repeat?Number(form.repeat):null,required_for_all:form.required};
  run(topic?`/topics/${topic.id}/actions/update`:'/topics',topic?{version:topic.version,...body,active:form.active}:body,data=>onDone(data.item));};
 return <form onSubmit={submit} className="mt-4 grid max-w-3xl gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-2">
  <Field label="Konu" className="sm:col-span-2"><input className="field" required maxLength={160} placeholder="ör. Kumpas kullanımı" value={form.name} onChange={e=>set({name:e.target.value})}/></Field>
  <Field label="Tür"><select className="field" value={form.category} onChange={e=>set({category:e.target.value})}>{Object.entries(CATEGORIES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
  <Field label="Kaç ayda bir tekrar? (boş = tekrar yok)"><input className="field" type="number" min={1} max={120} step={1} placeholder="ör. 12" value={form.repeat} onChange={e=>set({repeat:e.target.value})}/></Field>
  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.required} onChange={e=>set({required:e.target.checked})}/>Herkes almalı</label>
  {topic&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={e=>set({active:e.target.checked})}/>Etkin</label>}
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-2">{error}</p>}
  <div className="flex gap-2 sm:col-span-2"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}

// Yeni eğitim ya da planlananı düzeltme. preset: kişi durumundan gelen konu ve kişiler.
function TrainingForm({options,item=null,preset={},onDone,onCancel,onTopicAdded,onSessionExpired}) {
 const [form,setForm]=useState(()=>({topic_id:item?.topic.id??preset.topic_id??'',delivery:item?.delivery??'internal',planned_on:item?.planned_on??today(),trainer:item?.trainer??'',responsible_staff_id:item?.responsible.staff_id??'',notes:item?.notes??''}));
 const [chosen,setChosen]=useState(()=>new Set(item?item.participants.map(p=>p.staff_id):preset.staff_ids??[])),[search,setSearch]=useState(''),[newTopic,setNewTopic]=useState(false);
 const {busy,error,run}=useCommand(onSessionExpired), set=patch=>setForm(f=>({...f,...patch}));
 // Önceden seçilmiş ama artık pasif olan kişi, konu ve sorumlu listede kalır.
 const staff=[...(item?.participants??[]).filter(p=>!options.staff.some(s=>s.id===p.staff_id)).map(p=>({id:p.staff_id,full_name:p.full_name+' (pasif)',job_title_name:p.job_title_name})),...options.staff];
 const topics=options.topics.filter(t=>t.active||t.id===form.topic_id), lower=text=>text.toLocaleLowerCase('tr-TR');
 const shown=staff.filter(s=>lower(`${s.full_name} ${s.employee_no??''} ${s.job_title_name}`).includes(lower(search.trim())));
 const toggle=(ids,on)=>setChosen(old=>{const next=new Set(old);ids.forEach(id=>on?next.add(id):next.delete(id));return next;});
 const submit=e=>{e.preventDefault();const body={topic_id:form.topic_id,delivery:form.delivery,planned_on:form.planned_on,trainer:form.trainer.trim(),responsible_staff_id:form.responsible_staff_id,notes:form.notes.trim()||null,staff_ids:[...chosen]};
  run(item?`/${item.id}/actions/update`:'',item?{version:item.version,...body}:body,data=>onDone(data.item));};
 return <>{newTopic&&<TopicForm onCancel={()=>setNewTopic(false)} onSessionExpired={onSessionExpired} onDone={async topic=>{await onTopicAdded();set({topic_id:topic.id});setNewTopic(false);}}/>}
  <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
   <Field label="Konu" className="sm:col-span-2"><select className="field" required value={form.topic_id} onChange={e=>set({topic_id:e.target.value})}><option value="">Seçin…</option>{topics.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
   <div className="flex items-end">{onTopicAdded&&!newTopic&&<button type="button" className={ghost} onClick={()=>setNewTopic(true)}>Listede yok, konu ekle</button>}</div>
   <Field label="Eğitim nerede veriliyor?" className="sm:col-span-3"><select className="field" value={form.delivery} onChange={e=>set({delivery:e.target.value})}>{Object.entries(DELIVERY).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <Field label="Eğitim günü"><input type="date" className="field" required value={form.planned_on} onChange={e=>set({planned_on:e.target.value})}/></Field>
   <Field label="Eğitmen (kişi veya firma)"><input className="field" required maxLength={160} value={form.trainer} onChange={e=>set({trainer:e.target.value})}/></Field>
   <Field label="Sorumlu (işe yaradı mı, o değerlendirir)"><select className="field" required value={form.responsible_staff_id} onChange={e=>set({responsible_staff_id:e.target.value})}><option value="">Seçin…</option>
    {item&&!options.staff.some(s=>s.id===item.responsible.staff_id)&&<option value={item.responsible.staff_id}>{item.responsible.name} (pasif)</option>}{options.staff.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.job_title_name}</option>)}</select></Field>
   <Field label="Not (isteğe bağlı)" className="sm:col-span-3"><textarea className="field" rows={2} maxLength={2000} value={form.notes} onChange={e=>set({notes:e.target.value})}/></Field>
   <fieldset className="sm:col-span-3"><legend className="text-sm font-medium">Katılacaklar ({chosen.size} kişi)</legend>
    <div className="mt-2 flex flex-wrap items-center gap-3"><input className="field max-w-xs" aria-label="Katılacaklarda ara" placeholder="Ad, sicil veya görev ara" value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter') e.preventDefault();}}/>
     <button type="button" className={ghost} onClick={()=>toggle(shown.map(s=>s.id),true)}>{search.trim()?'Bulunanları seç':'Herkesi seç'}</button><button type="button" className={ghost} disabled={!chosen.size} onClick={()=>setChosen(new Set())}>Seçimi temizle</button></div>
    <div className="mt-2 grid max-h-72 gap-x-6 gap-y-1 overflow-y-auto rounded-lg border border-stone-200 p-3 sm:grid-cols-2 lg:grid-cols-3">{shown.map(s=><label key={s.id} className="flex items-center gap-2 text-sm">
     <input type="checkbox" checked={chosen.has(s.id)} onChange={e=>toggle([s.id],e.target.checked)}/><span>{s.full_name} <span className="text-xs text-slate-500">{s.job_title_name}</span></span></label>)}
     {!shown.length&&<p className="text-sm text-slate-500">Kişi bulunamadı.</p>}</div></fieldset>
   {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
   <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy||!chosen.size}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form></>;
}

function Detail({id,manage,options,onOpen,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[mode,setMode]=useState(null),[notice,setNotice]=useState(null);
 async function load() {try {setItem((await api(PATH+'/'+encodeURIComponent(id))).item);setError('');}catch(e){if(e.status===401) onSessionExpired();else setError(e.message);}}
 useEffect(()=>{load();},[]);// ilk yükleme
 const done=async data=>{setMode(null);setNotice(data?.repeat??null);await load();};
 const back=<button type="button" className={ghost} onClick={onBack}>← Eğitimler</button>;
 if(!item) return <>{back}<Alert text={error}/>{!error&&<p className="mt-4 text-sm text-slate-500">Getiriliyor…</p>}</>;
 const certificates=item.delivery==='external'&&item.status==='completed';
 if(mode==='print') return <AttendanceForm item={item} onClose={()=>setMode(null)}/>;
 const form={item,onDone:done,onCancel:()=>setMode(null),onSessionExpired};
 return <>{back}
  <h2 className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> · {item.topic.name}</h2>
  <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">{[['Durum',<Situation key="s" item={item}/>],[item.held_on?'Yapıldığı gün':'Planlanan gün',day(item.held_on??item.planned_on)],['Eğitmen',item.trainer],['Sorumlu',item.responsible.name],
   ['Eğitim şekli',DELIVERY[item.delivery]],...(item.delivery==='internal'&&item.status==='completed'?[['İmzalı katılım formunun yeri',item.document_place??<span key="d" className="text-amber-800">Yazılmadı</span>]]:[]),
   ['Tür',CATEGORIES[item.topic.category]],['Tekrar',item.topic.repeat_months?item.topic.repeat_months+' ayda bir':'Yok'],
   ...(item.evaluated?[['Değerlendiren',`${item.evaluated.by??'—'}, ${time(item.evaluated.at)}`]]:[]),...(item.cancelled?[['İptal nedeni',item.cancelled.reason]]:[]),...(item.notes?[['Not',item.notes]]:[]),
   ...(item.repeat_of?[['Tekrarlanan eğitim',<button key="r" type="button" className={link+' font-mono'} onClick={()=>onOpen(item.repeat_of.id)}>{item.repeat_of.number}</button>]]:[]),
   ...(item.repeated_by.length?[['Yeniden planlanan',item.repeated_by.map(r=><button key={r.id} type="button" className={link+' mr-2 font-mono'} onClick={()=>onOpen(r.id)}>{r.number}</button>)]]:[])]
   .map(([label,value])=><div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}</dl>
  <Alert text={error}/>{notice&&<p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Etkili olmayan kişiler için yeni eğitim planlandı: <button type="button" className={link+' font-mono'} onClick={()=>onOpen(notice.id)}>{notice.number}</button></p>}
  {!mode&&<div className="mt-5 flex flex-wrap gap-2">
   {item.delivery==='internal'&&item.status!=='cancelled'&&<button type="button" className={ghost} onClick={()=>setMode('print')}>Katılım formu yazdır</button>}
   {manage&&item.status==='completed'&&<button type="button" className={item.documents_missing?button:ghost} onClick={()=>setMode('documents')}>{certificates?'Sertifikaları yaz':'Belge yerini yaz'}</button>}
   {item.can_evaluate&&<button type="button" className={button} onClick={()=>setMode('evaluate')}>İşe yaradı mı? Değerlendir</button>}
   {manage&&item.status==='planned'&&<><button type="button" className={button} onClick={()=>setMode('complete')}>Eğitim yapıldı</button><button type="button" className={ghost} disabled={!options} onClick={()=>setMode('edit')}>Düzenle</button>
    <button type="button" className={ghost} onClick={()=>setMode('cancel')}>Eğitimi iptal et</button></>}
   {manage&&item.status==='completed'&&!item.evaluated&&<button type="button" className={ghost} onClick={()=>setMode('reopen')}>Katılımı geri al</button>}</div>}
  {mode==='edit'&&<TrainingForm {...form} options={options}/>}
  {mode==='complete'&&<CompleteForm {...form}/>}{mode==='evaluate'&&<EvaluateForm {...form}/>}{mode==='documents'&&<DocumentsForm {...form}/>}
  {mode==='cancel'&&<ReasonForm {...form} action="cancel" label="Neden iptal ediliyor?" submit="Eğitimi iptal et"/>}
  {mode==='reopen'&&<ReasonForm {...form} action="reopen" label="Neden geri alınıyor? (katılım yeniden girilir)" submit="Katılımı geri al"/>}
  {!['edit','complete','evaluate','documents'].includes(mode)&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   {['Kişi','Görev','Katıldı mı?',...(certificates?['Sertifika']:[]),'Sonuç'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead><tbody>{item.participants.map(p=><tr key={p.staff_id} className="border-b border-stone-100 align-top">
    <td className={td}>{p.full_name}{!p.active&&' (pasif)'}</td><td className={td}>{p.job_title_name}</td><td className={td}>{p.attended===null?'—':p.attended?'Katıldı':<span className="text-red-700">Katılmadı</span>}</td>
    {certificates&&<td className={td}>{!p.attended?'—':p.certificate_no?<>{p.certificate_no}<span className="block text-xs text-slate-500">{p.certificate_place}{p.certificate_valid_until&&' · '+day(p.certificate_valid_until)+' tarihine kadar'}</span></>:<span className="text-amber-800">Yazılmadı</span>}</td>}
    <td className={td}>{!p.result?'—':p.result==='effective'?<span className="text-emerald-700">Etkili</span>:<span className="font-semibold text-red-700">Etkili değil</span>}{p.result_note&&<span className="block whitespace-pre-wrap text-xs text-slate-500">{p.result_note}</span>}</td></tr>)}</tbody></table></div>}</>;
}
// Belge bilgisi: iç eğitimde imzalı formun yeri, dış eğitimde kişi başına sertifika. Sertifikası henüz gelmeyen satır boş bırakılabilir.
function DocumentsForm({item,onDone,onCancel,onSessionExpired}) {
 const people=item.participants.filter(p=>p.attended),[place,setPlace]=useState(item.document_place??'');
 const [rows,setRows]=useState(()=>Object.fromEntries(people.map(p=>[p.staff_id,{number:p.certificate_no??'',place:p.certificate_place??'',valid_until:p.certificate_valid_until??''}])));
 const {busy,error,run}=useCommand(onSessionExpired), set=(id,patch)=>setRows(r=>({...r,[id]:{...r[id],...patch}})), internal=item.delivery==='internal';
 const submit=e=>{e.preventDefault();run(`/${item.id}/actions/documents`,{version:item.version,...(internal?{document_place:place.trim()||null}
  :{certificates:people.map(p=>{const r=rows[p.staff_id];return {staff_id:p.staff_id,number:r.number.trim()||null,place:r.place.trim()||null,valid_until:r.valid_until||null};})})},onDone);};
 return <form className={'mt-5 rounded-xl border border-stone-200 p-4 '+(internal?'max-w-2xl':'')} onSubmit={submit}>
  {internal?<Field label="İmzalı katılım formu nerede duruyor?"><input className="field" maxLength={200} placeholder="ör. Kalite klasörü 3, sıra 12" value={place} onChange={e=>setPlace(e.target.value)}/></Field>
   :<><p className="text-sm">Sertifikası gelen kişinin numarasını ve belgenin yerini yazın. Gelmeyeni boş bırakın; eğitim "belge eksik" görünür. Geçerlilik tarihi yazılırsa süre yaklaşınca zil uyarır.</p>
    <div className="mt-3 divide-y divide-stone-200">{people.map(p=>{const r=rows[p.staff_id],need=Boolean(r.number.trim()||r.place.trim()||r.valid_until);return <fieldset key={p.staff_id} className="grid gap-3 py-3 sm:grid-cols-4"><legend className="sr-only">{p.full_name}</legend>
     <span aria-hidden="true" className="self-center text-sm font-medium">{p.full_name}</span>
     <Field label="Sertifika no"><input className="field" maxLength={100} required={need} value={r.number} onChange={e=>set(p.staff_id,{number:e.target.value})}/></Field>
     <Field label="Belgenin yeri"><input className="field" maxLength={200} required={need} placeholder="ör. Personel dosyası" value={r.place} onChange={e=>set(p.staff_id,{place:e.target.value})}/></Field>
     <Field label="Geçerlilik (varsa)"><input type="date" className="field" min={item.held_on} value={r.valid_until} onChange={e=>set(p.staff_id,{valid_until:e.target.value})}/></Field></fieldset>;})}</div></>}
  <Alert text={error}/><div className="mt-4 flex gap-2"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}
// Yazdırılan katılım formu: imzalar kâğıtta atılır. Eğitim yapıldıysa yalnız katılanlar yazılır.
function AttendanceForm({item,onClose}) {
 const head='border border-stone-600 bg-stone-100 p-1.5 text-left font-semibold', cell='border border-stone-600 p-1.5';
 const people=item.status==='completed'?item.participants.filter(p=>p.attended):item.participants;
 const row=(label,value)=><tr><th className={head+' w-1/4'}>{label}</th><td className={cell}>{value}</td></tr>;
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="mx-auto max-w-[210mm] bg-white p-[10mm] text-[12px] text-black shadow print:shadow-none">
   <table className="w-full border-collapse"><tbody><tr><td className="w-1/4 border border-stone-600 p-2 text-center"><img src={logo} alt="Firma logosu" className="mx-auto h-[12mm] w-auto object-contain"/></td>
    <td className="border border-stone-600 p-2 text-center text-base font-bold">EĞİTİM KATILIM FORMU</td><td className="w-1/4 border border-stone-600 p-2 text-center font-mono text-sm font-bold">{item.number}</td></tr></tbody></table>
   <table className="mt-4 w-full border-collapse"><tbody>{row('Eğitim konusu',item.topic.name)}{row('Eğitim günü',day(item.held_on??item.planned_on))}{row('Eğitmen',item.trainer)}{row('Eğitimin sorumlusu',item.responsible.name)}{item.notes&&row('Not',<span className="whitespace-pre-wrap">{item.notes}</span>)}</tbody></table>
   <p className="mt-4">Aşağıda imzası bulunan kişiler bu eğitime katıldığını onaylar.</p>
   <table className="mt-2 w-full border-collapse"><thead><tr><th className={head+' w-10'}>Sıra</th><th className={head}>Ad soyad</th><th className={head}>Sicil no</th><th className={head}>Görev</th><th className={head+' w-[45mm]'}>İmza</th></tr></thead>
    <tbody>{people.map((p,i)=><tr key={p.staff_id} className="h-[11mm] break-inside-avoid"><td className={cell}>{i+1}</td><td className={cell}>{p.full_name}</td><td className={cell}>{p.employee_no??''}</td><td className={cell}>{p.job_title_name}</td><td className={cell}/></tr>)}</tbody></table>
   <table className="mt-6 w-full break-inside-avoid border-collapse"><thead><tr><th className={head+' w-1/2'}>Eğitmen (ad, tarih, imza)</th><th className={head}>Eğitimin sorumlusu (ad, tarih, imza)</th></tr></thead><tbody><tr className="h-[20mm] align-top"><td className={cell}>{item.trainer}</td><td className={cell}>{item.responsible.name}</td></tr></tbody></table>
  </article></div>;
}
function ReasonForm({item,action,label,submit,onDone,onCancel,onSessionExpired}) {
 const [reason,setReason]=useState(''),{busy,error,run}=useCommand(onSessionExpired);
 return <form className="mt-5 max-w-2xl rounded-xl border border-stone-200 p-4" onSubmit={e=>{e.preventDefault();run(`/${item.id}/actions/${action}`,{version:item.version,reason:reason.trim()},onDone);}}>
  <Field label={label}><input className="field" required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></Field><Alert text={error}/>
  <div className="mt-4 flex gap-2"><button className={button} disabled={busy||!reason.trim()}>{submit}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}
function CompleteForm({item,onDone,onCancel,onSessionExpired}) {
 const [heldOn,setHeldOn]=useState(item.planned_on<today()?item.planned_on:today()),[absent,setAbsent]=useState([]),{busy,error,run}=useCommand(onSessionExpired);
 const submit=e=>{e.preventDefault();run(`/${item.id}/actions/complete`,{version:item.version,held_on:heldOn,participants:item.participants.map(p=>({staff_id:p.staff_id,attended:!absent.includes(p.staff_id)}))},onDone);};
 return <form className="mt-5 max-w-2xl rounded-xl border border-stone-200 p-4" onSubmit={submit}><Field label="Yapıldığı gün" className="max-w-xs"><input type="date" className="field" required max={today()} value={heldOn} onChange={e=>setHeldOn(e.target.value)}/></Field>
  <fieldset className="mt-4"><legend className="text-sm font-medium">Kimler katıldı? Gelmeyenin işaretini kaldırın.</legend><div className="mt-2 grid gap-1 sm:grid-cols-2">{item.participants.map(p=><label key={p.staff_id} className="flex items-center gap-2 text-sm">
   <input type="checkbox" checked={!absent.includes(p.staff_id)} onChange={e=>setAbsent(list=>e.target.checked?list.filter(x=>x!==p.staff_id):[...list,p.staff_id])}/>{p.full_name}</label>)}</div></fieldset><Alert text={error}/>
  <div className="mt-4 flex gap-2"><button className={button} disabled={busy||absent.length===item.participants.length}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}
function EvaluateForm({item,onDone,onCancel,onSessionExpired}) {
 const people=item.participants.filter(p=>p.attended),[results,setResults]=useState({}),[notes,setNotes]=useState({}),[replanOn,setReplanOn]=useState('');
 const {busy,error,run}=useCommand(onSessionExpired), failed=people.filter(p=>results[p.staff_id]==='not_effective');
 const submit=e=>{e.preventDefault();run(`/${item.id}/actions/evaluate`,{version:item.version,replan_on:failed.length?replanOn:null,
  results:people.map(p=>({staff_id:p.staff_id,result:results[p.staff_id],note:results[p.staff_id]==='not_effective'?notes[p.staff_id]?.trim()??'':null}))},onDone);};
 return <form className="mt-5 max-w-3xl rounded-xl border border-stone-200 p-4" onSubmit={submit}><p className="text-sm">Kişi öğrendiğini işinde uygulayabiliyor mu? "Etkili değil" denilen kişi için eğitim yeniden planlanır. Kaydedilen değerlendirme değiştirilemez.</p>
  <button type="button" className={ghost+' mt-3'} onClick={()=>setResults(Object.fromEntries(people.map(p=>[p.staff_id,'effective'])))}>Hepsi etkili</button>
  <div className="mt-3 divide-y divide-stone-200">{people.map(p=><fieldset key={p.staff_id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm"><legend className="sr-only">{p.full_name}</legend><span aria-hidden="true" className="min-w-44 font-medium">{p.full_name}</span>
   {[['effective','Etkili'],['not_effective','Etkili değil']].map(([value,label])=><label key={value} className="flex items-center gap-2"><input type="radio" required name={'result-'+p.staff_id} checked={results[p.staff_id]===value} onChange={()=>setResults(r=>({...r,[p.staff_id]:value}))}/>{label}</label>)}
   {results[p.staff_id]==='not_effective'&&<input className="field min-w-60 flex-1" required maxLength={1000} aria-label={p.full_name+' için neden etkili değil'} placeholder="Neden? ör. Ölçüyü yanlış okuyor" value={notes[p.staff_id]??''} onChange={e=>setNotes(n=>({...n,[p.staff_id]:e.target.value}))}/>}</fieldset>)}</div>
  {failed.length>0&&<Field label={`Yeni eğitim günü (${failed.length} kişi)`} className="mt-3 max-w-xs"><input type="date" className="field" required min={today()} value={replanOn} onChange={e=>setReplanOn(e.target.value)}/></Field>}<Alert text={error}/>
  <div className="mt-4 flex gap-2"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}
