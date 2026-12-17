import {useEffect,useState} from 'react';
import {api} from '../../../lib/api.js';
import {collectPages} from '../../../lib/collect-pages.js';
import {listItems,listLots} from '../api.js';

const button='rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
const tool=i=>['cutting_tool','holder'].includes(i.kind);
const date=x=>new Date(x).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});
const qty=x=>String(x).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'').replace('.',',');
const captions={units:'Birim tanımları stok kartlarının mevcut adet hesabını değiştirmez.',
 calibrations:'Yeni sonucu Ölçüm aletleri sekmesinden kaydedin. Burada geçmiş sonuçları inceleyebilirsiniz.',
 'tool-loans':'Zimmetli miktar iade alınıncaya kadar kullanılamaz. İade tüm zimmet miktarını serbest bırakır.',
 'tool-life':'Kullanım ve bileme geçmişi stok kartına göre tutulur. Kaydedilen olaylar değiştirilemez.'};
function Field({label,children}){return <label className="grid gap-1 text-sm">{label}{children}</label>;}
export default function Tools({type,can,busy,run,keys,onSessionExpired}){
 const unit=type==='units',loan=type==='tool-loans',life=type==='tool-life',base='/stock/'+type;
 const allowed=k=>can('stock.'+type+'.'+k);
 const create=unit?'create':loan?'issue':life?'record':null;
 const [data,setData]=useState(null),[form,setForm]=useState(null),[error,setError]=useState(''),[q,setQ]=useState('');
 useEffect(()=>{
  if(busy)return;
  let live=true;
  setError('');setData(null);
  const all=path=>collectPages(offset=>api(path+'?limit=100&offset='+offset)).then(r=>r.items);
  const options=loan&&allowed('issue')?collectPages(offset=>listLots({status:'released',limit:100,offset})).then(r=>r.items.filter(l=>tool(l.item)&&Number(l.available)>0)):
   life&&allowed('record')?collectPages(offset=>listItems({limit:100,offset})).then(r=>r.items.filter(tool)):[];
  Promise.all([all(base),options,loan&&allowed('issue')?all(base+'/recipients'):life&&allowed('record')?all(base+'/machines'):[]])
   .then(([rows,options,choices])=>{if(live)setData({rows,options,choices});})
   .catch(e=>{if(live){if(e.status===401)onSessionExpired();else setError(e.message);}});
  return ()=>{live=false;};
 },[busy,type]);
 const bind=k=>({className:'field',value:form[k]??'',onChange:e=>setForm({...form,[k]:e.target.value})});
 async function submit(e){
  e.preventDefault();
  if(!data||busy)return;
  const row=form.row;
  let path=base,body;
  if(unit){
   if(row)path+='/'+row.id+'/actions/update';
   body={...(row?{version:row.version}:{code:form.code}),name:form.name,dimension:form.dimension};
  }else if(loan&&row){
   path+='/'+row.id+'/actions/return';body={version:row.version,return_condition:form.note};
  }else if(loan){
   const lot=data.options.find(l=>l.id===form.item);
   if(!lot)return;
   path+='/'+lot.id+'/actions/issue';body={version:lot.version,user_id:form.person,quantity:form.amount.replace(',','.')};
  }else body={item_id:form.item,machine_id:form.machine||null,kind:form.kind,minutes:form.amount.replace(',','.')};
  if(await run(()=>api(path,{method:'POST',body,idempotencyKey:keys.current.keyFor({path,body})}),'İşlem kaydedildi.'))setForm(null);
 }
 if(error)return <p role="alert">{error}</p>;
 if(!data)return <p>Yükleniyor…</p>;
 const filtered=data.rows.filter(r=>Object.values(r).join(' ').toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr')));
 const row=form?.row;
 return <section className="mt-6 space-y-4">
  <p className="text-sm">{captions[type]}</p>
  <div className="flex flex-wrap gap-3"><input className="field max-w-sm" aria-label="Kayıt ara" placeholder="Kod veya ad ara" value={q} onChange={e=>setQ(e.target.value)}/>
   {create&&allowed(create)&&!form&&<button className={button} disabled={busy} onClick={()=>setForm({kind:'usage'})}>{unit?'Yeni birim':loan?'Takım zimmetle':'Kullanım veya bileme ekle'}</button>}</div>
  {form&&<form onSubmit={submit} className="grid gap-4 rounded-xl border p-4 md:grid-cols-2">
   {unit?<><Field label="Birim kodu"><input required disabled={!!row} maxLength={20} {...bind('code')}/></Field>
    <Field label="Birim adı"><input required maxLength={100} {...bind('name')}/></Field>
    <Field label="Boyut (ör. uzunluk)"><input required maxLength={60} {...bind('dimension')}/></Field></>:
    row?<Field label={row.number+' · '+row.recipient+' · İade durumu'}><input required maxLength={250} {...bind('note')}/></Field>:
    <><Field label={loan?'Serbest lot':'Takım'}><select required {...bind('item')}><option value="">{data.options.length?'Seçin':'Uygun takım bulunamadı'}</option>
     {data.options.map(x=><option key={x.id} value={x.id}>{loan?x.item.code+' · '+x.gkk_number+' · Serbest '+qty(x.available):x.code+' · '+x.name}</option>)}</select></Field>
     {loan?<Field label="Teslim alan"><select required {...bind('person')}><option value="">{data.choices.length?'Personel seçin':'Hesaba bağlı etkin personel yok'}</option>
      {data.choices.map(x=><option key={x.id} value={x.id}>{x.name} · {x.employee_no||'#'+x.id}</option>)}</select></Field>:
     <><Field label="İşlem"><select {...bind('kind')}><option value="usage">Kullanım</option><option value="sharpening">Bileme</option></select></Field>
      <Field label="Tezgâh"><select {...bind('machine')}><option value="">Belirtilmedi</option>{data.choices.map(x=><option key={x.id} value={x.id}>{x.code}</option>)}</select></Field></>}
     <Field label={loan?'Miktar':'Süre (dakika)'}><input required inputMode="decimal" {...bind('amount')}/></Field></>}
   <div className="flex items-end gap-3"><button disabled={busy} className={button}>{loan&&row?'İadeyi kaydet':'Kaydet'}</button>
    <button type="button" onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
  {!filtered.length&&<p>Kayıt bulunamadı.</p>}
  {filtered.map(r=><article key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
   <div><strong>{r.number} {r.code} · {r.name}</strong>
    {unit?<p>{r.dimension}</p>:loan?<><p>{r.recipient} · {r.gkk_number} · {qty(r.quantity)} adet · {date(r.issued_at)}</p>
     <p>{r.returned_at?'İade alındı · '+date(r.returned_at)+' · '+r.return_condition:'Zimmette'}</p></>:
     life?<p>{date(r.occurred_at)} · {r.kind==='usage'?'Kullanım':'Bileme'} · {qty(r.minutes)} dk · {r.machine||'Tezgâh belirtilmedi'}</p>:
     <><p>{r.calibrated_on} → {r.valid_until} · {r.result==='pass'?'Uygun':'Uygun değil'} · {r.certificate_no||'Sertifika yok'}</p><p>{r.performed_by} {r.notes}</p></>}
   </div>
   {!form&&unit&&allowed('update')&&<button className={button} onClick={()=>setForm({...r,row:r})}>Düzenle</button>}
   {!form&&loan&&r.status==='issued'&&allowed('return')&&<button className={button} onClick={()=>setForm({row:r})}>İade al</button>}
  </article>)}
 </section>;
}
