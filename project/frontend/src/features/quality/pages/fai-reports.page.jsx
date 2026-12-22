// React kancaları.
import { Fragment, useEffect, useRef, useState } from 'react';
// Backend isteği ve komut anahtarı.
import { api,commandKeys } from '../../../lib/api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50';
const cellInput='w-full rounded border border-stone-300 px-1.5 py-1 text-sm';
export const FAI_STATUS={draft:'Taslak',submitted:'Onay bekliyor',approved:'Onaylandı',cancelled:'İptal'};
const STATUS_TONE={draft:'bg-amber-100 text-amber-900',submitted:'bg-sky-100 text-sky-900',approved:'bg-emerald-100 text-emerald-900',cancelled:'bg-stone-100 text-stone-600'};
const TYPE={full:'Tam FAI',partial:'Kısmi FAI'};
const REASON={new_part:'Yeni parça / ilk üretim',revision_change:'Tasarım (revizyon) değişikliği',process_change:'Proses / yöntem değişikliği',
 production_gap:'2 yıldan uzun üretim arası',supplier_change:'Tedarikçi / üretim yeri değişikliği',customer_request:'Müşteri talebi',other:'Diğer'};
const RESULT={pass:'Uygun',fail:'Uygun değil'};
const FORM1_LABELS=[['part_number','Parça numarası'],['part_name','Parça adı'],['serial_number','Seri numarası'],['drawing_number','Resim numarası'],
 ['drawing_revision','Resim revizyonu'],['part_revision','Parça revizyonu'],['additional_changes','Ek değişiklikler'],['process_reference','Üretim proses referansı'],
 ['organization_name','Üretici firma'],['supplier_code','Tedarikçi kodu'],['purchase_order','Müşteri sipariş no (PO)']];
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const qs=values=>{const p=new URLSearchParams(Object.entries(values).filter(([,v])=>v!==''&&v!=null));return p.size?'?'+p:'';};
const blank=value=>value===''?null:value;
const tolerance=r=>r.kind==='attribute'?'—':[r.nominal,r.lower_limit!=null||r.upper_limit!=null?`(${r.lower_limit??'—'} / ${r.upper_limit??'—'})`:null].filter(Boolean).join(' ')||'—';
// Gönderme engelleri (backend kodu → ekran metni).
const PROBLEM={FAI_NO_CHARACTERISTICS:'Form 3\'te en az bir karakteristik olmalı.',FAI_RESULT_MISSING:'Form 3\'te sonucu girilmemiş karakteristik var.',
 FAI_NONCONFORMANCE_REQUIRED:'Uygun olmayan karakteristiklere uygunsuzluk (UYG) numarası yazılmalı.',FAI_TEST_RESULT_MISSING:'Form 2\'deki testlerin sonucu girilmeli.'};
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const StatusBadge=({status})=><span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold '+STATUS_TONE[status]}>{FAI_STATUS[status]}</span>;
// Kalite → FAI raporları (AS9102 Form 1/2/3; K-107). "İlk ürün" işaretli iş emrinin sevkiyatı onaylı FAI ister.
export default function FaiReportsPage({openId,selectId,user,onSessionExpired}) {
 const can={create:user.permissions.includes('quality.fai-reports.create'),submit:user.permissions.includes('quality.fai-reports.submit'),
  approve:user.permissions.includes('quality.fai-reports.approve')};
 const [filters,setFilters]=useState({status:'open',q:''}),[page,setPage]=useState(null),[item,setItem]=useState(null),[creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[version,setVersion]=useState(0);
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const load=(current=filters)=>api('/quality/fai-reports'+qs({...current,limit:100})).then(setPage).catch(fail);
 useEffect(()=>{load();},[version]);// komut sonrası tazele
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);setVersion(v=>v+1);return data??true;}
  catch(e){fail(e);return null;}
  finally{setBusy(false);}
 }
 const shared={busy,keys,run,can};
 useEffect(()=>{
  setItem(null);
  if(!openId)return;
  let current=true;
  setCreating(false);setError('');
  api('/quality/fai-reports/'+encodeURIComponent(openId)).then(d=>{if(current)setItem(d.item);}).catch(e=>{if(current)fail(e);});
  return ()=>{current=false;};
 },[openId,version]);
 if(openId&&String(item?.id)!==openId)return <div role="status">{error||'Kayıt yükleniyor…'} <button type="button" onClick={()=>selectId(null)}>Listeye dön</button></div>;
 return <section aria-labelledby="fai-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="fai-title" className="font-semibold">FAI raporları (İlk ürün muayenesi)</h2>
  <p className="mt-2 max-w-3xl text-sm text-slate-500">"İlk ürün" işaretli iş emrinde onaylı FAI raporu olmadan sevkiyatın kalite onayı (COC) verilmez ve sevk edilmez; üretim
   sürer. Rapor açılınca Form 1 (parça), Form 2 (malzeme ve özel prosesler) ve Form 3 (balon listesi + iş emrindeki son ölçümler) sistemden doldurulur; taslakta
   düzeltilir, gönderilir ve onaylanır. Onaylanan rapor değişmez.</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {creating?<CreateReport {...shared} fail={fail} onDone={id=>{setCreating(false);selectId(id);}} onCancel={()=>setCreating(false)}/>
   :item?<ReportDetail key={item.id+':'+item.version} item={item} {...shared} onBack={()=>selectId(null)}/>
   :<div className="mt-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
     <form onSubmit={e=>{e.preventDefault();load(filters);}} className="grid flex-1 gap-4 sm:grid-cols-3">
      <Field label="Durum"><select className="field" value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}>
       <option value="open">Taslak + onay bekleyen</option><option value="">Tümü</option>{Object.entries(FAI_STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Ara (FAI no, iş emri, parça no)"><input className="field" value={filters.q} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
      <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
     </form>
     {can.create&&<button type="button" className={button} onClick={()=>{setCreating(true);setNotice('');setError('');}}>+ FAI raporu aç</button>}
    </div>
    {page&&!page.items.length&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan rapor yok.</p>}
    {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
     <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">FAI no</th><th className="py-2 pr-3">İş emri</th>
      <th className="py-2 pr-3">Parça</th><th className="py-2 pr-3">Tür</th><th className="py-2 pr-3">Karakteristik</th><th className="py-2">Durum</th></tr></thead>
     <tbody>{page.items.map(f=><tr key={f.id} className="border-b border-stone-100">
      <td className="py-2.5 pr-3"><button type="button" className="font-mono font-semibold text-teal-800 underline underline-offset-4" onClick={()=>selectId(f.id)}>{f.number}</button></td>
      <td className="py-2.5 pr-3 font-mono">{f.work_order.number}</td><td className="py-2.5 pr-3">{f.part_no}</td><td className="py-2.5 pr-3">{TYPE[f.fai_type]}</td>
      <td className="py-2.5 pr-3">{f.summary.characteristics} · <span className="text-emerald-700">{f.summary.pass} uygun</span>
       {f.summary.fail>0&&<span className="text-red-700"> · {f.summary.fail} uygun değil</span>}{f.summary.missing>0&&<span className="text-amber-700"> · {f.summary.missing} eksik</span>}</td>
      <td className="py-2.5"><StatusBadge status={f.status}/></td></tr>)}</tbody></table></div>}
    {page&&page.total>page.items.length&&<p className="mt-3 text-xs text-slate-500">İlk {page.items.length} kayıt gösteriliyor ({page.total}). Süzgeci daraltın.</p>}
   </div>}
 </section>;
}
// Açılış: FAI bekleyen iş emri + tür + neden.
function CreateReport({busy,keys,run,fail,onDone,onCancel}) {
 const [candidates,setCandidates]=useState(null),[form,setForm]=useState({work_order_id:'',fai_type:'full',reason:'new_part',reason_note:''});
 useEffect(()=>{api('/quality/fai-reports/candidates').then(d=>setCandidates(d.items)).catch(fail);},[]);
 const noteNeeded=form.reason==='other'||form.fai_type==='partial';
 async function submit(e) {
  e.preventDefault();
  const body={work_order_id:form.work_order_id,fai_type:form.fai_type,reason:form.reason,reason_note:blank(form.reason_note.trim())};
  const data=await run(()=>api('/quality/fai-reports',{method:'POST',body,idempotencyKey:keys.current.keyFor({create:body})}),'FAI raporu açıldı; formlar sistemden dolduruldu.');
  if(data?.id) onDone(data.id);
 }
 return <form onSubmit={submit} className="mt-6 space-y-4">
  <h3 className="text-lg font-semibold">FAI raporu aç</h3>
  {candidates&&!candidates.length&&<p className="text-sm text-slate-500">FAI bekleyen iş emri yok. İş emrinin planında "İlk ürün" işaretlenince burada görünür.</p>}
  <div className="grid gap-4 sm:grid-cols-3">
   <Field label="İş emri"><select className="field" required value={form.work_order_id} onChange={e=>setForm({...form,work_order_id:e.target.value})}>
    <option value="">Seçin</option>{(candidates??[]).map(w=><option key={w.id} value={w.id}>{w.number} · {w.part_no}{w.drawing_revision?' Rev '+w.drawing_revision:''}</option>)}</select></Field>
   <Field label="Tür"><select className="field" value={form.fai_type} onChange={e=>setForm({...form,fai_type:e.target.value})}>
    {Object.entries(TYPE).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
   <Field label="Neden"><select className="field" value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}>
    {Object.entries(REASON).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
  </div>
  <Field label={noteNeeded?'Açıklama (kısmi FAI ve "Diğer" için zorunlu)':'Açıklama'}><input className="field" maxLength={500} required={noteNeeded} value={form.reason_note}
   onChange={e=>setForm({...form,reason_note:e.target.value})}/></Field>
  <div className="flex gap-2"><button className={button} disabled={busy}>Aç</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Ayrıntı: taslakta üç form düzenlenir; gönder / onayla / taslağa döndür / iptal; yazdırma görünümü.
function ReportDetail({item,busy,keys,run,can,onBack}) {
 const f=item, editable=f.status==='draft'&&can.create;
 const [draft,setDraft]=useState(()=>({fai_type:f.fai_type,reason:f.reason,reason_note:f.reason_note??'',form1:f.form1,form2:f.form2,form3:f.form3}));
 const [dirty,setDirty]=useState(false),[reasonFor,setReasonFor]=useState(null),[reasonText,setReasonText]=useState(''),[printing,setPrinting]=useState(false);
 const change=updater=>{setDraft(current=>updater(current));setDirty(true);};
 const act=(action,body,message)=>run(()=>api(`/quality/fai-reports/${encodeURIComponent(f.id)}/actions/${action}`,{method:'POST',body,
  idempotencyKey:keys.current.keyFor({id:f.id,action,body})}),message);
 const save=()=>act('update',{version:f.version,fai_type:draft.fai_type,reason:draft.reason,reason_note:blank(draft.reason_note.trim()),form1:draft.form1,form2:draft.form2,form3:draft.form3},'Rapor kaydedildi.');
 if(printing) return <PrintView f={f} onClose={()=>setPrinting(false)}/>;
 return <div className="mt-6 space-y-6">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← FAI raporları</button>
   <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{f.number}</span><span className="font-mono">· {f.work_order.number}</span>
    <span>{f.part_no}</span><StatusBadge status={f.status}/></h3>
   <p className="mt-1 text-sm text-slate-500">Açan {f.created_by??'—'} · {time(f.created_at)}{f.submitted_at&&` · Hazırlayan ${f.submitted_by} · ${time(f.submitted_at)}`}
    {f.approved_at&&` · Onaylayan ${f.approved_by} · ${time(f.approved_at)}`}{f.cancelled_at&&` · İptal ${f.cancelled_by} · ${time(f.cancelled_at)} — ${f.cancel_reason}`}</p></div>
  <div className="grid gap-4 sm:grid-cols-3">
   <Field label="Tür"><select className="field" disabled={!editable} value={draft.fai_type} onChange={e=>change(d=>({...d,fai_type:e.target.value}))}>
    {Object.entries(TYPE).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
   <Field label="Neden"><select className="field" disabled={!editable} value={draft.reason} onChange={e=>change(d=>({...d,reason:e.target.value}))}>
    {Object.entries(REASON).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
   <Field label="Açıklama"><input className="field" disabled={!editable} maxLength={500} value={draft.reason_note} onChange={e=>change(d=>({...d,reason_note:e.target.value}))}/></Field>
  </div>
  <Form1 form={draft.form1} editable={editable} onChange={form1=>change(d=>({...d,form1}))}/>
  <Form2 form={draft.form2} editable={editable} onChange={form2=>change(d=>({...d,form2}))}/>
  <Form3 rows={draft.form3} editable={editable} onChange={form3=>change(d=>({...d,form3}))}/>
  {f.status==='draft'&&f.submit_problem&&!dirty&&<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Gönderilemez: {PROBLEM[f.submit_problem]??f.submit_problem}</p>}
  {reasonFor&&<div className="space-y-3 rounded-2xl border-2 border-red-300 p-4">
   <Field label={reasonFor==='cancel'?'İptal gerekçesi':'Taslağa döndürme gerekçesi'}><input className="field" maxLength={500} value={reasonText} onChange={e=>setReasonText(e.target.value)}/></Field>
   <div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>act(reasonFor,{version:f.version,reason:reasonText},
    reasonFor==='cancel'?'Rapor iptal edildi.':'Rapor taslağa döndürüldü.')}>{reasonFor==='cancel'?'İptal et':'Taslağa döndür'}</button>
    <button type="button" className={ghost} onClick={()=>setReasonFor(null)}>Vazgeç</button></div></div>}
  {!reasonFor&&<div className="flex flex-wrap gap-2">
   {editable&&<button type="button" className={button} disabled={busy||!dirty} onClick={save}>Kaydet</button>}
   {editable&&<button type="button" className={ghost} disabled={busy||dirty} title="Malzeme, proses ve ölçüm satırlarını sistemden tazeler; elle girilenler korunur"
    onClick={()=>act('refill',{version:f.version},'Formlar sistem verisiyle tazelendi.')}>Sistemden yeniden doldur</button>}
   {f.status==='draft'&&can.submit&&<button type="button" className={button} disabled={busy||dirty||Boolean(f.submit_problem)}
    onClick={()=>act('submit',{version:f.version},'Rapor onaya gönderildi.')}>Onaya gönder</button>}
   {f.status==='submitted'&&can.approve&&<button type="button" className={button} disabled={busy} onClick={()=>{
    if(window.confirm('FAI raporu onaylansın mı? Onaylanan rapor değişmez ve iş emrinin sevkiyatı açılır.')) act('approve',{version:f.version},'Rapor onaylandı; iş emri sevk edilebilir.');}}>Onayla</button>}
   {f.status==='submitted'&&can.approve&&<button type="button" className={ghost} disabled={busy} onClick={()=>{setReasonFor('reject');setReasonText('');}}>Taslağa döndür</button>}
   {['draft','submitted'].includes(f.status)&&can.create&&<button type="button" className={danger} disabled={busy} onClick={()=>{setReasonFor('cancel');setReasonText('');}}>İptal et</button>}
   <button type="button" className={ghost} disabled={dirty} onClick={()=>setPrinting(true)}>Yazdır / PDF</button>
  </div>}
  {dirty&&<p className="text-sm text-amber-800">Kaydedilmemiş değişiklik var.</p>}
 </div>;
}
function Form1({form,editable,onChange}) {
 return <fieldset className="rounded-2xl border border-stone-200 p-4"><legend className="px-1 text-sm font-semibold">Form 1 — Parça numarası sorumluluğu</legend>
  <div className="grid gap-3 sm:grid-cols-3">{FORM1_LABELS.map(([key,label])=><Field key={key} label={label}>
   <input className="field" disabled={!editable} maxLength={200} value={form[key]??''} onChange={e=>onChange({...form,[key]:blank(e.target.value)})}/></Field>)}
   <Field label="Detay / montaj"><select className="field" disabled={!editable} value={form.detail_or_assembly} onChange={e=>onChange({...form,detail_or_assembly:e.target.value})}>
    <option value="detail">Detay parça</option><option value="assembly">Montaj</option></select></Field></div>
 </fieldset>;
}
// Satır tablosu: sütunlar [anahtar, başlık, genişlik, tür]; sistem satırları "Sistem" etiketi taşır; elle eklenen satır silinebilir.
function RowsTable({title,rows,columns,editable,empty,onChange,newRow}) {
 const set=(index,key,value)=>onChange(rows.map((r,i)=>i===index?{...r,[key]:value,...(r.source?{source:'manual'}:{})}:r));
 return <div className="mt-3"><div className="flex items-center justify-between"><h4 className="text-sm font-semibold">{title}</h4>
  {editable&&<button type="button" className={ghost} onClick={()=>onChange([...rows,newRow()])}>+ Satır</button>}</div>
  {!rows.length?<p className="mt-1 text-sm text-slate-500">{empty}</p>:<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
   <thead className="text-xs text-slate-500"><tr>{columns.map(([key,label])=><th key={key} className="py-1 pr-2">{label}</th>)}<th/></tr></thead>
   <tbody>{rows.map((r,i)=><tr key={i} className="border-t border-stone-100 align-top">{columns.map(([key,,width,kind])=><td key={key} className={'py-1 pr-2 '+(width??'')}>
    {!editable?(kind==='result'?(RESULT[r[key]]??'—'):(r[key]??'—'))
     :kind==='result'?<select className={cellInput} value={r[key]??''} onChange={e=>set(i,key,blank(e.target.value))}><option value="">—</option>
      <option value="pass">Uygun</option><option value="fail">Uygun değil</option></select>
     :kind==='kind'?<select className={cellInput} value={r[key]} onChange={e=>set(i,key,e.target.value)}><option value="variable">Ölçü</option><option value="attribute">Nitel</option></select>
     :<input className={cellInput} value={r[key]??''} onChange={e=>set(i,key,blank(e.target.value))}/>}</td>)}
    <td className="py-1 text-xs whitespace-nowrap">{r.source==='system'?<span className="text-slate-400">Sistem</span>
     :editable&&<button type="button" className="text-red-700" onClick={()=>onChange(rows.filter((_,j)=>j!==i))}>Sil</button>}</td></tr>)}</tbody></table></div>}
 </div>;
}
function Form2({form,editable,onChange}) {
 return <fieldset className="rounded-2xl border border-stone-200 p-4"><legend className="px-1 text-sm font-semibold">Form 2 — Ürün sorumluluğu (malzeme, özel proses, test)</legend>
  <RowsTable title="Malzemeler" rows={form.materials} editable={editable} empty="İş emrine stoktan malzeme verilmedi." onChange={materials=>onChange({...form,materials})}
   newRow={()=>({name:'',specification:null,lot_no:null,certificate_no:null,supplier:null,source:'manual'})}
   columns={[['name','Malzeme'],['specification','Spesifikasyon'],['lot_no','Lot / döküm'],['certificate_no','Sertifika no'],['supplier','Tedarikçi']]}/>
  <RowsTable title="Özel prosesler" rows={form.processes} editable={editable} empty="Dış proses gönderimi yok." onChange={processes=>onChange({...form,processes})}
   newRow={()=>({process:'',specification:null,supplier:null,certificate_no:null,source:'manual'})}
   columns={[['process','Proses'],['specification','Spesifikasyon'],['supplier','Tedarikçi'],['certificate_no','Sertifika no']]}/>
  <RowsTable title="Fonksiyonel testler" rows={form.tests} editable={editable} empty="Test yok." onChange={tests=>onChange({...form,tests})}
   newRow={()=>({name:'',procedure:null,result:null,certificate_no:null})}
   columns={[['name','Test'],['procedure','Prosedür'],['result','Sonuç','w-36','result'],['certificate_no','Rapor / sertifika no']]}/>
 </fieldset>;
}
function Form3({rows,editable,onChange}) {
 const fail=rows.filter(r=>r.result==='fail').length, missing=rows.filter(r=>!r.result).length;
 return <fieldset className="rounded-2xl border border-stone-200 p-4"><legend className="px-1 text-sm font-semibold">Form 3 — Karakteristik muayenesi</legend>
  <p className="text-sm text-slate-500">{rows.length} karakteristik{fail>0&&<span className="text-red-700"> · {fail} uygun değil</span>}{missing>0&&<span className="text-amber-700"> · {missing} sonuç eksik</span>}.
   Kaynak: parçanın balon listesi (yoksa iş emri planındaki ölçüler); sonuç iş emrindeki son ölçüm.</p>
  <RowsTable title="" rows={rows} editable={editable} empty="Karakteristik yok. Balon listesi girin ya da satır ekleyin." onChange={onChange}
   newRow={()=>({balloon_no:'',requirement:null,kind:'variable',nominal:null,lower_limit:null,upper_limit:null,unit:null,actual:null,result:null,instrument:null,nonconformance_no:null,source:'manual'})}
   columns={[['balloon_no','Balon','w-16'],['requirement','Gereklilik'],['kind','Tür','w-24','kind'],['nominal','Nominal','w-20'],['lower_limit','Alt','w-20'],['upper_limit','Üst','w-20'],
    ['unit','Birim','w-14'],['actual','Ölçülen','w-24'],['result','Sonuç','w-32','result'],['instrument','Ölçü aleti','w-28'],['nonconformance_no','UYG no','w-28']]}/>
 </fieldset>;
}
// Yazdırma görünümü (A4 dikey). Kaydedilmiş rapor yazdırılır.
function PrintView({f,onClose}) {
 const th='border border-black px-1.5 py-1 text-left font-semibold', td='border border-black px-1.5 py-1 align-top';
 const sign=(label,name,at)=><div className="flex-1 border border-black p-2"><div className="text-[9pt]">{label}</div><div className="mt-1 font-semibold">{name??'—'}</div><div className="text-[9pt]">{time(at)}</div></div>;
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button>
   <button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="mx-auto max-w-[210mm] space-y-4 bg-white p-[8mm] text-[10pt] text-black shadow print:shadow-none">
   <header className="flex items-start justify-between border-b-2 border-black pb-2"><div><h1 className="text-lg font-bold">İlk Ürün Muayene Raporu (FAI)</h1>
    <p>AS9102 · {TYPE[f.fai_type]} · {REASON[f.reason]}{f.reason_note?' — '+f.reason_note:''}</p></div>
    <div className="text-right"><div className="font-mono text-base font-bold">{f.number}</div><div>İş emri {f.work_order.number}</div><div>{FAI_STATUS[f.status]}</div></div></header>
   <section><h2 className="mb-1 font-bold">Form 1 — Parça numarası sorumluluğu</h2>
    <table className="w-full border-collapse"><tbody>{[...FORM1_LABELS,['detail_or_assembly','Detay / montaj']].reduce((acc,item,i)=>{if(i%2===0)acc.push([item]);else acc.at(-1).push(item);return acc;},[])
     .map((pair,i)=><tr key={i}>{pair.map(([key,label])=><Fragment key={key}><th className={th+' w-[22%]'}>{label}</th>
      <td className={td}>{key==='detail_or_assembly'?(f.form1[key]==='assembly'?'Montaj':'Detay parça'):(f.form1[key]??'—')}</td></Fragment>)}</tr>)}</tbody></table></section>
   <section><h2 className="mb-1 font-bold">Form 2 — Ürün sorumluluğu</h2>
    <table className="w-full border-collapse"><thead><tr><th className={th}>Malzeme / proses / test</th><th className={th}>Spesifikasyon / prosedür</th><th className={th}>Lot · tedarikçi</th>
     <th className={th}>Sertifika / sonuç</th></tr></thead><tbody>
     {f.form2.materials.map((m,i)=><tr key={'m'+i}><td className={td}>{m.name}</td><td className={td}>{m.specification??'—'}</td><td className={td}>{[m.lot_no,m.supplier].filter(Boolean).join(' · ')||'—'}</td><td className={td}>{m.certificate_no??'—'}</td></tr>)}
     {f.form2.processes.map((p,i)=><tr key={'p'+i}><td className={td}>{p.process}</td><td className={td}>{p.specification??'—'}</td><td className={td}>{p.supplier??'—'}</td><td className={td}>{p.certificate_no??'—'}</td></tr>)}
     {f.form2.tests.map((x,i)=><tr key={'t'+i}><td className={td}>{x.name}</td><td className={td}>{x.procedure??'—'}</td><td className={td}>—</td><td className={td}>{[RESULT[x.result],x.certificate_no].filter(Boolean).join(' · ')||'—'}</td></tr>)}
     {!f.form2.materials.length&&!f.form2.processes.length&&!f.form2.tests.length&&<tr><td className={td} colSpan={4}>—</td></tr>}</tbody></table></section>
   <section><h2 className="mb-1 font-bold">Form 3 — Karakteristik muayenesi</h2>
    <table className="w-full border-collapse"><thead><tr><th className={th}>Balon</th><th className={th}>Gereklilik</th><th className={th}>Nominal (alt / üst)</th><th className={th}>Ölçülen</th>
     <th className={th}>Sonuç</th><th className={th}>Alet</th><th className={th}>UYG no</th></tr></thead><tbody>{f.form3.map(r=><tr key={r.balloon_no}>
      <td className={td+' font-mono'}>{r.balloon_no}</td><td className={td}>{r.requirement??'—'}</td><td className={td}>{tolerance(r)}{r.unit&&r.kind!=='attribute'?' '+r.unit:''}</td>
      <td className={td}>{r.actual??'—'}</td><td className={td}>{RESULT[r.result]??'—'}</td><td className={td}>{r.instrument??'—'}</td><td className={td}>{r.nonconformance_no??'—'}</td></tr>)}</tbody></table></section>
   <footer className="flex gap-3 pt-2">{sign('Hazırlayan',f.submitted_by,f.submitted_at)}{sign('Onaylayan',f.approved_by,f.approved_at)}</footer>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Kalite → FAI raporları" ekranı (Adım 24, K-107). Liste (süzgeç), FAI bekleyen iş emrinden açma, taslakta Form 1/2/3 düzenleme,
 * sistemden yeniden doldurma, onaya gönderme, onay / taslağa döndürme, iptal ve yazdırma (AS9102 düzeni). Sevkiyat kapısı ve bütün denetimler backend'dedir.
 */
