// Kalite → Müşteri şikâyetleri (K-142; AS9100 9.1.2): kayıt, sorumlu ve cevap günü, haklı mı kararı, yapılan, müşteriye verilen cevap, DÖF, kapanış.
import { useEffect,useRef,useState } from 'react';
import { api,commandKeys } from '../../../lib/api.js';
import { OpenCapaForm,CAPA_STATUS } from './corrective-actions.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const link='text-left text-teal-800 underline underline-offset-4';
const cell='py-2 pr-3';
const PATH='/quality/complaints';
export const COMPLAINT_TOPICS={dimension:'Ölçü hatası',surface:'Yüzey / kaplama',missing:'Eksik ya da yanlış parça',delay:'Geç teslim',packaging:'Paketleme / hasar',document:'Belge (COC, sertifika)',communication:'İletişim',other:'Diğer'};
const CHANNELS={phone:'Telefon',email:'E-posta',visit:'Ziyaret',other:'Diğer'};
const VERDICTS={justified:'Haklı',unjustified:'Haklı değil'};
const STATUS={open:'Açık',closed:'Kapandı',cancelled:'İptal'};
const FILTERS={open:'Açık olanlar',unanswered:'Cevap bekleyenler',late:'Cevabı gecikenler',closed:'Kapananlar',cancelled:'İptal edilenler',all:'Tümü'};
const day=value=>value?value.split('-').reverse().join('.'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
export const addDays=(date,days)=>{const value=new Date(date+'T00:00:00Z');value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);};
const query=values=>'?'+new URLSearchParams(Object.entries(values).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));
const Alert=({text})=>text?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{text}</p>:null;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Komut: çalışıyor / hata durumu ve tekrar koruması.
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
// Şikâyetin sıradaki işi.
export function nextStep(item) {
 if(item.status!=='open') return null;
 if(item.late) return ['Cevap gecikti','text-red-700'];
 if(!item.verdict) return ['Haklı mı kararı bekliyor','text-amber-800'];
 if(item.verdict.value==='justified'&&!item.action_taken) return ['Ne yapıldığı yazılacak','text-amber-800'];
 if(!item.answer) return ['Müşteriye cevap bekliyor','text-amber-800'];
 return ['Kapatılabilir','text-emerald-700'];
}

export default function ComplaintsPage({user,initialId=null,onSessionExpired,onOpenCapa}) {
 const manage=user.permissions.includes('quality.complaints.manage');
 const [filters,setFilters]=useState({q:'',status:'open',topic:''}),[page,setPage]=useState(null),[error,setError]=useState(''),[open,setOpen]=useState(initialId),[creating,setCreating]=useState(false);
 const ticket=useRef(0);
 useEffect(()=>()=>{ticket.current++;},[]);
 async function load(offset=0,values=filters) {
  const mine=++ticket.current;
  try {const data=await api(PATH+query({...values,limit:50,offset}));if(mine===ticket.current){setPage(data);setError('');}}
  catch(e){if(mine!==ticket.current) return;if(e.status===401) onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{if(!open&&!creating) load();},[open,creating]);// liste görünürken yükle
 const pick=patch=>{const next={...filters,...patch};setFilters(next);load(0,next);};
 const box='rounded-2xl border border-stone-200 bg-white p-6';
 if(open) return <section className={box}><Detail key={open} id={open} user={user} manage={manage} onOpen={setOpen} onOpenCapa={onOpenCapa} onBack={()=>setOpen(null)} onSessionExpired={onSessionExpired}/></section>;
 if(creating) return <section className={box}><button type="button" className={ghost} onClick={()=>setCreating(false)}>← Şikâyet listesi</button><h2 className="mt-4 font-semibold">Yeni şikâyet</h2>
  <ComplaintForm onCancel={()=>setCreating(false)} onSessionExpired={onSessionExpired} onDone={item=>{setCreating(false);setOpen(item.id);}}/></section>;
 return <section aria-labelledby="complaints-title" className={box}>
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="complaints-title" className="font-semibold">Müşteri şikâyetleri</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Müşterinin şikâyeti, haklı olup olmadığı, ne yapıldığı ve müşteriye verilen cevap. Cevap günü yaklaşınca sorumlunun zilinde uyarı çıkar.</p></div>
   {manage&&<button type="button" className={button} onClick={()=>setCreating(true)}>Yeni şikâyet</button>}</div>
  <form className="mt-5 grid gap-4 sm:grid-cols-6" onSubmit={e=>{e.preventDefault();load(0);}}>
   <Field label="Ara (numara, müşteri, parça)" className="sm:col-span-2"><input className="field" maxLength={100} value={filters.q} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
   <Field label="Durum"><select className="field" value={filters.status} onChange={e=>pick({status:e.target.value})}>{Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <Field label="Konu"><select className="field" value={filters.topic} onChange={e=>pick({topic:e.target.value})}><option value="">Hepsi</option>{Object.entries(COMPLAINT_TOPICS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <div className="flex items-end"><button className={button}>Listele</button></div></form>
  <Alert text={error}/>
  {page&&!page.items.length&&<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Bu süzgeçte şikâyet yok.</p>}
  {page?.items.length>0&&<div className="mt-5 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   {['Numara','Müşteri','Konu','Geliş','Son cevap günü','Sorumlu','Durum'].map(h=><th key={h} className={cell}>{h}</th>)}</tr></thead><tbody>{page.items.map(x=>{const step=nextStep(x);return <tr key={x.id} className="border-b border-stone-100 align-top">
    <td className={cell}><button type="button" className={link+' font-mono'} onClick={()=>setOpen(x.id)}>{x.number}</button></td>
    <td className={cell}>{x.customer.name}<span className="block text-xs text-slate-500">{[x.customer.code,x.part?.part_no].filter(Boolean).join(' · ')}</span></td>
    <td className={cell}>{COMPLAINT_TOPICS[x.topic]}{x.repeated&&<span className="block text-xs font-semibold text-amber-800">tekrar geldi</span>}</td><td className={cell}>{day(x.received_on)}</td>
    <td className={cell+(x.late?' font-semibold text-red-700':'')}>{day(x.due_date)}{x.answer&&<span className="block text-xs text-slate-500">cevap {day(x.answer.on)}</span>}</td><td className={cell}>{x.owner.name}</td>
    <td className={cell}>{STATUS[x.status]}{x.verdict&&' · '+VERDICTS[x.verdict.value]}{step&&<span className={'block text-xs font-semibold '+step[1]}>{step[0]}</span>}</td></tr>;})}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm"><button type="button" className={ghost} disabled={page.offset===0} onClick={()=>load(Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span><button type="button" className={ghost} disabled={page.offset+page.limit>=page.total} onClick={()=>load(page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Yeni şikâyet ya da düzeltme. Son cevap günü geliş gününden hesaplanır; elle değiştirilince artık kendiliğinden değişmez.
function ComplaintForm({item=null,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState({customer_id:item?.customer.id??'',shipment_id:item?.shipment?.id??'',part_id:item?.part?.id??'',received_on:item?.received_on??today(),channel:item?.channel??'phone',topic:item?.topic??'',
  description:item?.description??'',owner_user_id:item?.owner.id??'',due_date:item?.due_date??''});
 const [options,setOptions]=useState(null),[links,setLinks]=useState({parts:[],shipments:[]}),[loadError,setLoadError]=useState(''),[dueEdited,setDueEdited]=useState(Boolean(item));
 const {busy,error,run}=useCommand(onSessionExpired), set=patch=>setForm(f=>({...f,...patch}));
 const failed=e=>{if(e.status===401) onSessionExpired();else setLoadError(e.message);};
 useEffect(()=>{api(PATH+'/options').then(data=>{setOptions(data);if(!item) setForm(f=>f.due_date?f:{...f,due_date:addDays(f.received_on,data.response_days)});}).catch(failed);},[]);// seçenekler
 useEffect(()=>{
  if(!form.customer_id){setLinks({parts:[],shipments:[]});return undefined;}
  let current=true;
  api(PATH+'/links'+query({customer_id:form.customer_id})).then(data=>{if(current) setLinks(data);}).catch(e=>{if(current) failed(e);});
  return ()=>{current=false;};
 },[form.customer_id]);
 const received=value=>set({received_on:value,...(!dueEdited&&value&&options?{due_date:addDays(value,options.response_days)}:{})});
 const pickShipment=id=>set({shipment_id:id,...(id?{part_id:links.shipments.find(s=>s.id===id)?.part_id??''}:{})});
 // Kayıttaki değer listede yoksa (eski sevkiyat, artık yetkisi olmayan sorumlu) seçili kalır.
 const keep=(list,saved)=>saved&&!list.some(x=>x.id===saved.id)?[saved,...list]:list, same=form.customer_id===item?.customer.id;
 const owners=keep(options?.owners??[],item&&{id:item.owner.id,full_name:item.owner.name}), shipments=keep(links.shipments,same?item?.shipment:null), parts=keep(links.parts,same?item?.part:null);
 const submit=e=>{e.preventDefault();const body={...form,description:form.description.trim(),shipment_id:form.shipment_id||null,part_id:form.part_id||null};
  run(item?`/${item.id}/actions/update`:'',item?{version:item.version,...body}:body,data=>onDone(data.item));};
 return <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-3">
  <Field label="Müşteri"><select className="field" required value={form.customer_id} onChange={e=>set({customer_id:e.target.value,shipment_id:'',part_id:''})}><option value="">Seçin</option>
   {(options?.customers??(item?[item.customer]:[])).map(c=><option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></Field>
  <Field label="Ne zaman geldi?"><input type="date" className="field" required max={today()} value={form.received_on} onChange={e=>received(e.target.value)}/></Field>
  <Field label="Nasıl geldi?"><select className="field" value={form.channel} onChange={e=>set({channel:e.target.value})}>{Object.entries(CHANNELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
  <Field label="Konu"><select className="field" required value={form.topic} onChange={e=>set({topic:e.target.value})}><option value="">Seçin</option>{Object.entries(COMPLAINT_TOPICS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
  <Field label="Sevkiyat (biliniyorsa)"><select className="field" disabled={!form.customer_id} value={form.shipment_id} onChange={e=>pickShipment(e.target.value)}><option value="">Bilinmiyor</option>
   {shipments.map(s=><option key={s.id} value={s.id}>{[s.number,day(s.shipped_on),s.part_no,Number(s.quantity).toLocaleString('tr-TR')+' adet'].filter(Boolean).join(' · ')}</option>)}</select></Field>
  <Field label="Parça (biliniyorsa)"><select className="field" disabled={!form.customer_id||Boolean(form.shipment_id)} value={form.part_id} onChange={e=>set({part_id:e.target.value})}><option value="">Bilinmiyor</option>
   {parts.map(p=><option key={p.id} value={p.id}>{p.part_no}{p.name?' · '+p.name:''}</option>)}</select></Field>
  <Field label="Şikâyet" className="sm:col-span-3"><textarea className="field" rows={3} required maxLength={4000} placeholder="ör. Gelen 50 parçanın 4'ünde kaplama lekesi var" value={form.description} onChange={e=>set({description:e.target.value})}/></Field>
  <Field label="Sorumlu"><select className="field" required value={form.owner_user_id} onChange={e=>set({owner_user_id:e.target.value})}><option value="">Seçin</option>{owners.map(o=><option key={o.id} value={o.id}>{o.full_name}</option>)}</select></Field>
  <Field label="Son cevap günü"><input type="date" className="field" required min={form.received_on} value={form.due_date} onChange={e=>{setDueEdited(true);set({due_date:e.target.value});}}/></Field>
  <p className="self-end pb-2 text-xs text-slate-500">Sorumlu listesinde şikâyetleri görme izni olan kişiler vardır.</p>
  {(error||loadError)&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error||loadError}</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy||!options}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}

function Detail({id,user,manage,onOpen,onOpenCapa,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[mode,setMode]=useState(null),[notice,setNotice]=useState('');
 const command=useCommand(onSessionExpired);
 async function load() {
  try {setItem((await api(PATH+'/'+id)).item);setError('');}catch(e){if(e.status===401) onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 const back=<button type="button" className={ghost} onClick={onBack}>← Şikâyet listesi</button>;
 if(!item) return <>{back}{error?<Alert text={error}/>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</>;
 const act=(name,values,message)=>command.run(`/${id}/actions/${name}`,{version:item.version,...values},async()=>{setMode(null);await load();setNotice(message);});
 const start=name=>{setNotice('');setMode(name);};
 const handle=item.can_handle, justified=item.verdict?.value==='justified', step=nextStep(item);
 const canCapa=justified&&!item.capa&&item.status!=='cancelled'&&user.permissions.includes('quality.corrective-actions.create'), readCapa=user.permissions.includes('quality.corrective-actions.read')&&onOpenCapa;
 const editor=(name,props)=><TextForm {...props} busy={command.busy} error={command.error} onCancel={()=>setMode(null)} onSave={values=>act(name,values,props.saved)}/>;
 return <>{back}
  <h2 className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> — {item.customer.name}</h2>
  <p className="mt-1 text-sm text-slate-500">{STATUS[item.status]}{step&&<> · <span className={'font-semibold '+step[1]}>{step[0]}</span></>} · kaydeden {item.created_by??'—'}, {time(item.created_at)}</p>
  <Alert text={error||(mode?'':command.error)}/>{notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {item.repeated&&<div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Bu müşteriden aynı konuda daha önce de şikâyet geldi.{item.capa_suggested&&' DÖF açmanız önerilir.'}</p>
   <p className="mt-1">{item.previous.map((p,i)=><span key={p.id}>{i>0&&', '}<button type="button" className="font-mono underline underline-offset-4" onClick={()=>onOpen(p.id)}>{p.number}</button> ({day(p.received_on)}{p.verdict?', '+VERDICTS[p.verdict].toLocaleLowerCase('tr-TR'):''})</span>)}</p>
   {item.capa_suggested&&!justified&&<p className="mt-1 text-xs">DÖF, şikâyet "haklı" bulununca açılabilir.</p>}</div>}
  {mode==='edit'?<ComplaintForm item={item} onCancel={()=>setMode(null)} onSessionExpired={onSessionExpired} onDone={async()=>{setMode(null);await load();setNotice('Şikâyet düzeltildi.');}}/>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-4">
   {[['Konu',COMPLAINT_TOPICS[item.topic]],['Geliş',`${day(item.received_on)} · ${CHANNELS[item.channel]}`],['Sorumlu',item.owner.name],['Son cevap günü',<span className={item.late?'font-semibold text-red-700':''}>{day(item.due_date)}</span>],
    ['Sevkiyat',item.shipment?`${item.shipment.number} · ${day(item.shipment.shipped_on)} · ${item.shipment.work_order_number}`:'—'],['Parça',item.part?[item.part.part_no,item.part.name].filter(Boolean).join(' · '):'—']].map(([label,value])=>
    <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd>{value}</dd></div>)}
   <div className="sm:col-span-4"><dt className="text-xs text-slate-500">Şikâyet</dt><dd className="whitespace-pre-line">{item.description}</dd></div></dl>}
  <Step title="1. Şikâyet haklı mı?" edit={handle&&mode!=='decide'&&(item.verdict?'Değiştir':'Karar yaz')} onEdit={()=>start('decide')}>
   {mode==='decide'?<VerdictForm item={item} busy={command.busy} error={command.error} onCancel={()=>setMode(null)} onSave={values=>act('decide',values,'Karar kaydedildi.')}/>
    :item.verdict?<><p className="font-semibold">{VERDICTS[item.verdict.value]}</p><p className="mt-1 whitespace-pre-line">{item.verdict.reason}</p><Who by={item.verdict.by} at={time(item.verdict.at)}/></>:<Waiting/>}</Step>
  {(justified||item.action_taken)&&<Step title="2. Ne yapıldı?" edit={handle&&mode!=='action'&&(item.action_taken?'Değiştir':'Yaz')} onEdit={()=>start('action')}>
   {mode==='action'?editor('record-action',{field:'action_taken',value:item.action_taken,label:'Yapılanlar',placeholder:'ör. 4 parça geri alındı, yenileri gönderildi',saved:'Yapılanlar kaydedildi.'})
    :item.action_taken?<p className="whitespace-pre-line">{item.action_taken}</p>:<Waiting/>}</Step>}
  <Step title={(justified||item.action_taken?'3':'2')+'. Müşteriye ne cevap verildi?'} edit={handle&&mode!=='answer'&&(item.answer?'Değiştir':'Yaz')} onEdit={()=>start('answer')}>
   {mode==='answer'?editor('record-answer',{field:'answer',value:item.answer?.text,label:'Verilen cevap',placeholder:'ör. Telefonla arandı, yeni parçaların cuma günü gideceği söylendi',date:{name:'answered_on',value:item.answer?.on??today(),min:item.received_on},saved:'Cevap kaydedildi.'})
    :item.answer?<><p className="whitespace-pre-line">{item.answer.text}</p><Who by={item.answer.by} at={day(item.answer.on)}/></>:<Waiting/>}</Step>
  {(item.capa||canCapa)&&<Step title="DÖF" edit={canCapa&&mode!=='capa'&&'DÖF aç'} onEdit={()=>start('capa')}>
   {item.capa?<p>{readCapa?<button type="button" className={link+' font-mono'} onClick={()=>onOpenCapa(item.capa.id)}>{item.capa.number}</button>:<span className="font-mono">{item.capa.number}</span>} ({CAPA_STATUS[item.capa.status]})</p>
    :mode==='capa'?<OpenCapaForm source={{field:'customer_complaint_id',id:item.id,label:item.number,description:item.description}} onSessionExpired={onSessionExpired} onCancel={()=>setMode(null)}
      onCreated={async created=>{setMode(null);await load();setNotice(`${created.number} açıldı.`);}}/>:<p className="text-slate-500">İsteğe bağlı: aynı sorunun bir daha olmaması için açılır.</p>}</Step>}
  {item.ended&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm">{STATUS[item.status]}: {item.ended.by}, {time(item.ended.at)}{item.ended.reason&&' · '+item.ended.reason}</p>}
  {item.status==='open'&&!mode&&<div className="mt-6 flex flex-wrap gap-2">
   {handle&&step?.[0]==='Kapatılabilir'&&<button type="button" className={button} disabled={command.busy} onClick={()=>act('close',{},'Şikâyet kapandı.')}>Şikâyeti kapat</button>}
   {manage&&<button type="button" className={ghost} onClick={()=>start('edit')}>Düzelt</button>}
   {manage&&!item.capa&&<button type="button" className={ghost} onClick={()=>start('cancel')}>İptal et</button>}</div>}
  {mode==='cancel'&&<div className="mt-6 rounded-xl border border-stone-200 p-4"><p className="text-sm font-semibold">Şikâyeti iptal et</p><p className="mb-3 mt-1 text-xs text-slate-500">Yanlış açılan kayıt içindir. Haksız şikâyet iptal edilmez, "haklı değil" yazılıp kapatılır.</p>
   {editor('cancel',{field:'reason',label:'İptal nedeni',action:'İptal et',max:1000,saved:'Şikâyet iptal edildi.'})}</div>}
 </>;
}
const Waiting=()=><p className="text-slate-500">Henüz yazılmadı.</p>;
const Who=({by,at})=><p className="mt-1 text-xs text-slate-500">{by} · {at}</p>;
function Step({title,edit,onEdit,children}) {
 return <div className="mt-4 rounded-xl border border-stone-200 p-4 text-sm"><div className="mb-2 flex items-center justify-between gap-3"><h3 className="font-semibold">{title}</h3>
  {edit&&<button type="button" className={ghost} onClick={onEdit}>{edit}</button>}</div>{children}</div>;
}
function VerdictForm({item,busy,error,onSave,onCancel}) {
 const [verdict,setVerdict]=useState(item.verdict?.value??''),[reason,setReason]=useState(item.verdict?.reason??'');
 return <form onSubmit={e=>{e.preventDefault();onSave({verdict,reason:reason.trim()});}}>
  <fieldset className="flex flex-wrap gap-5"><legend className="sr-only">Karar</legend>{Object.entries(VERDICTS).map(([v,l])=><label key={v} className="flex items-center gap-2"><input type="radio" name="verdict" required checked={verdict===v} onChange={()=>setVerdict(v)}/>{l}</label>)}</fieldset>
  <Field label="Neden?" className="mt-3"><textarea className="field" rows={3} required maxLength={2000} placeholder="ör. Banyo sıcaklığı düşükmüş, lekeler bizden kaynaklı" value={reason} onChange={e=>setReason(e.target.value)}/></Field>
  <FormEnd busy={busy||!verdict||!reason.trim()} error={error} onCancel={onCancel}/></form>;
}
function TextForm({field,value='',label,placeholder,date=null,action='Kaydet',max=4000,busy,error,onSave,onCancel}) {
 const [text,setText]=useState(value??''),[on,setOn]=useState(date?.value??'');
 return <form onSubmit={e=>{e.preventDefault();onSave({[field]:text.trim(),...(date?{[date.name]:on}:{})});}}>
  {date&&<Field label="Hangi gün?" className="mb-3 max-w-xs"><input type="date" className="field" required min={date.min} max={today()} value={on} onChange={e=>setOn(e.target.value)}/></Field>}
  <Field label={label}><textarea className="field" rows={3} required maxLength={max} placeholder={placeholder} value={text} onChange={e=>setText(e.target.value)}/></Field>
  <FormEnd busy={busy||!text.trim()} error={error} action={action} onCancel={onCancel}/></form>;
}
const FormEnd=({busy,error,action='Kaydet',onCancel})=><>{error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
 <div className="mt-3 flex gap-2"><button className={button} disabled={busy}>{action}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></>;

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Müşteri şikâyetleri" ekranı (K-142): liste, kayıt / düzeltme, karar, yapılan, cevap, DÖF açma, kapanış, iptal.
 * Düğmeler izne ve sorumluluğa göre görünür (can_handle sunucudan gelir); asıl denetim backend'dedir (quality.complaints.*). E-posta gönderilmez.
 */
