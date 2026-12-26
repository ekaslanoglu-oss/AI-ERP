import {allAt} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Tanım listesi istekleri.
import { definitionApi } from '../api.js';
// Komut anahtarı üretici ve ortak istek.
import { api,commandKeys } from '../../../lib/api.js';
// Dış proses türleri (mevcut ekran, buraya taşındı).
import ProcessTypesPage from './process-types.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='field !px-2 !py-2';
const DEPARTMENTS={production:'Üretim',quality:'Kalite',planning:'Planlama',sales:'Satış',warehouse:'Depo',purchasing:'Satın alma',management:'Yönetim',other:'Diğer'};
const KINDS={machine:'Tezgâh / makine',measuring:'Ölçüm aleti',other:'Diğer ekipman'};
const CATEGORIES={lifecycle:'Sipariş / sevk adımı',machining:'Talaşlı (föylü)',manual:'Elle / diğer',inspection:'Kontrol'};
// FRM-05 sipariş formunun F tablosundaki satırlar (order-document.jsx CHECKS ile aynı sıra).
const FORM_ROWS=['Malzeme sertifikası','Uygunluk belgesi (CoC)','Ölçüm raporu','İlk ürün muayenesi (FAI)','Tahribatsız muayene','Isıl işlem raporu','Kaplama / boya raporu','Test raporu','İzlenebilirlik','Üretim ve kontrol kayıtları','Uygunsuzluk bildirimi','Son kontrol ve sevk onayı'].map((label,i)=>[String(i+1),label]);
// Genel tanım listesi: satır içi düzenleme, ekleme, pasife alma / etkinleştirme, silme (yalnız kullanılmamış kayıt). columns: {key,label,type:'text'|'select'|'checkbox',options,width,upper,locked(row)}.
// extra: isteğe bağlı ek sütun {label, render(row, reload)} (ör. personel PIN'i).
function DefinitionList({title,description,path,columns,blank,canUpdate,onSessionExpired,options={},extra=null}) {
 const service=useRef(definitionApi(path)).current, keys=useRef(commandKeys());
 const [items,setItems]=useState(null),[edits,setEdits]=useState({}),[draft,setDraft]=useState(blank),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const fields=columns.map(c=>c.key);
 const pick=row=>Object.fromEntries(fields.map(key=>[key,row[key]??(columns.find(c=>c.key===key).type==='checkbox'?false:'')]));
 async function load() {
  try {const data=await service.list();setItems(data.items);setEdits(Object.fromEntries(data.items.map(row=>[row.id,{...pick(row),active:row.active}])));}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[path]);// liste değişince yeniden yükle
 // Boş metin → null (isteğe bağlı alanlar).
 const body=values=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,typeof value==='string'&&!value.trim()?null:(typeof value==='string'?value.trim():value)]));
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setNotice(message);await load();return true;}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}return false;}
  finally{setBusy(false);}
 }
 const changed=row=>JSON.stringify(edits[row.id])!==JSON.stringify({...pick(row),active:row.active});
 const label=row=>row.full_name||row.name||row.code||'Kayıt';
 // Pasife al / etkinleştir: kayıtlı değerlerle, yalnız durum değişir (kaydedilmemiş düzenlemeler gönderilmez).
 const toggle=row=>{const b={version:row.version,...body(pick(row)),active:!row.active};
  return run(()=>service.update(row.id,b,keys.current.keyFor({id:row.id,b})),row.active?'Pasife alındı; yeni kayıtlarda seçilemez.':'Etkinleştirildi.');};
 // Sil: yalnız hiç kullanılmamış kayıt; kullanılmışsa sunucu reddeder.
 const remove=row=>{if(!window.confirm('"'+label(row)+'" silinsin mi? Bu işlem geri alınamaz. Kullanılmış kayıt silinemez; pasife alınır.')) return null;
  const b={version:row.version};return run(()=>service.remove(row.id,b,keys.current.keyFor({remove:row.id,b})),'Silindi.');};
 const input=(column,value,onChange,{row=null,disabled})=>{
  const locked=column.locked?.(row);
  if(column.type==='checkbox') return <input type="checkbox" checked={value===true} disabled={disabled||locked} onChange={e=>onChange(e.target.checked)} aria-label={column.label}/>;
  if(column.type==='select') {const list=typeof column.options==='function'?column.options(row):column.options??options[column.key]??[];
   return <select className={small+(column.width?' '+column.width:'')} value={value??''} disabled={disabled||locked} onChange={e=>onChange(e.target.value)} aria-label={column.label}>
    {column.optional!==false&&<option value="">—</option>}{list.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>;}
  // Uzun metin: iki satırlık kutu (satır sonu kabul edilmez).
  if(column.wide) return <textarea className={small+' !w-60'} rows={2} value={value??''} maxLength={column.max??100} disabled={disabled||locked} onChange={e=>onChange(e.target.value.replace(/\s*\n\s*/g,' '))} aria-label={column.label}/>;
  return <input className={small+(column.upper?' uppercase':'')} value={value??''} maxLength={column.max??100} disabled={disabled||locked} onChange={e=>onChange(e.target.value)} aria-label={column.label}/>;
 };
 return <div>
  <h3 className="font-semibold">{title}</h3>{description&&<p className="mt-1 text-sm text-slate-500">{description}</p>}
  {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {!items?<p className="mt-4 text-sm text-slate-500">Getiriliyor…</p>:<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>{columns.map(c=><th key={c.key} className="py-2 pr-2">{c.label}</th>)}<th className="py-2 pr-2">Durum</th>{extra&&<th className="py-2 pr-2">{extra.label}</th>}<th/></tr></thead>
   <tbody>{items.map(row=>{const e=edits[row.id];return <tr key={row.id} className={'border-b border-stone-100 '+(row.active?'':'text-slate-400')}>
    {columns.map(c=><td key={c.key} className="py-2 pr-2">{input(c,e[c.key],value=>setEdits({...edits,[row.id]:{...e,[c.key]:value}}),{row,disabled:busy||!canUpdate})}</td>)}
    <td className="py-2 pr-2">{row.active?'Etkin':'Pasif'}</td>
    {extra&&<td className="py-2 pr-2">{extra.render(row,load)}</td>}
    {/* Düğmeler pasif satırın gri yazısını miras almaz; pasif kayıtta "Etkinleştir" belirgin gösterilir. */}
    <td className="py-2 text-slate-900">{canUpdate&&<div className={columns.some(c=>c.wide)?"flex w-24 flex-col gap-1":"flex flex-nowrap gap-2"}><button type="button" className={ghost} disabled={busy||!changed(row)} onClick={()=>{const b={version:row.version,...body(e)};run(()=>service.update(row.id,b,keys.current.keyFor({id:row.id,b})),'Kaydedildi.');}}>Kaydet</button>
     <button type="button" className={row.active?ghost+' whitespace-nowrap':'whitespace-nowrap rounded-lg border border-teal-700 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50'}
      disabled={busy} onClick={()=>toggle(row)}>{row.active?'Pasife al':'Etkinleştir'}</button>
     <button type="button" className={ghost+' !border-red-300 text-red-700'} disabled={busy} onClick={()=>remove(row)}>Sil</button></div>}</td>
   </tr>;})}</tbody></table></div>}
  {canUpdate&&<form onSubmit={e=>{e.preventDefault();const b=body(draft);run(()=>service.create(b,keys.current.keyFor({add:b})),'Eklendi.').then(done=>{if(done)setDraft(blank);});}}
   className="mt-4 flex flex-wrap items-end gap-2 rounded-lg bg-stone-50 p-3">
   {columns.map(c=><label key={c.key} className="text-sm"><span className="mb-1 block text-xs font-medium">{c.label}</span>{input(c,draft[c.key],value=>setDraft({...draft,[c.key]:value}),{disabled:busy})}</label>)}
   <button className={button} disabled={busy}>Ekle</button></form>}
 </div>;
}
// Personel atölye PIN'i (Adım 11): durum, geçici PIN verme, kilit açma (users.staff.pin).
function StaffPin({row,reload,onSessionExpired}) {
 const [pin,setPin]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const keys=useRef(commandKeys());
 async function run(path,body,done) {
  setBusy(true);setMessage('');
  try {await api('/users/staff/'+encodeURIComponent(row.id)+'/actions/'+path,{method:'POST',body,idempotencyKey:keys.current.keyFor({id:row.id,path,body})});keys.current.reset();setPin(null);setMessage(done);await reload();}
  catch(e){if(e.status===401)onSessionExpired();else setMessage(e.message);}
  finally{setBusy(false);}
 }
 const state=row.pin_locked?'Kilitli':!row.has_pin?'PIN yok':row.pin_temporary?'Geçici (değiştirilmeli)':'Var';
 return <div className="min-w-48 text-xs">
  <span className={row.pin_locked?'font-semibold text-red-700':!row.has_pin?'text-amber-700':''}>{state}</span>
  {row.active&&(pin===null?<button type="button" className="ml-2 text-teal-800 underline" disabled={busy} onClick={()=>setPin('')}>{row.has_pin?'Yeni geçici PIN':'PIN ver'}</button>
   :<span className="mt-1 flex gap-1"><input className={small+' !w-24'} type="password" inputMode="numeric" minLength={6} maxLength={6} autoComplete="off" placeholder="6 rakam" value={pin}
     onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/><button type="button" className={ghost+' !px-2 !py-1'} disabled={busy||pin.length<4} onClick={()=>run('set-pin',{pin},'Geçici PIN verildi; kişi ilk kullanımda kendi PIN\'ini belirler.')}>Kaydet</button>
     <button type="button" className={ghost+' !px-2 !py-1'} onClick={()=>setPin(null)}>Vazgeç</button></span>)}
  {row.pin_locked&&<button type="button" className="ml-2 text-teal-800 underline" disabled={busy} onClick={()=>run('unlock-pin',{},'Kilit açıldı.')}>Kilidi aç</button>}
  {message&&<span className="mt-1 block text-slate-600">{message}</span>}
 </div>;
}
// Tanım listeleri ve görünürlükleri (her biri kendi izniyle); ana menüde "Tanımlar" başlığının alt ekranlarıdır.
export function definitionSections(user) {
 const can=code=>user.permissions.includes(code);
 return [
  ['staff','Personel',can('users.staff.read')],['job-titles','Görevler (Atölye)',can('users.staff.read')],['machines','Makine ve ekipman',can('settings.machines.read')],
  ['machine-groups','Tezgâh grupları',can('settings.machines.read')],['operation-types','İşlem türleri',can('settings.operation-types.read')],
  ['process-types','Dış proses türleri',can('settings.process-types.read')],['material-prices','Malzeme fiyatları',can('settings.material-prices.read')],
  // Neden listeleri (K-117).
  ['downtime-reasons','Duruş nedenleri',can('settings.definitions.read')],['scrap-reasons','Hurda nedenleri',can('settings.definitions.read')],
  // Satın alma kalite şartları (K-144).
  ['quality-requirements','Kalite şartları (satın alma)',can('purchasing.orders.read')]].filter(([,,visible])=>visible);
// definitionSections sonu.
}
// Tek bir tanım listesi ekranı (section: definitionSections anahtarı); liste seçimi ana menüden yapılır.
export default function DefinitionsPage({user,section,onSessionExpired}) {
 const can=code=>user.permissions.includes(code);
 const sections=definitionSections(user);
 // Seçim listeleri: görevler, tezgâh grupları, kullanıcılar (izin varsa).
 const [lists,setLists]=useState({job_title_id:[],machine_group_id:[],user_id:[]});
 useEffect(()=>{
  const load=async()=>{
   const next={job_title_id:[],machine_group_id:[],user_id:[]};
   try {
    if(can('users.staff.read')) next.job_title_id=(await definitionApi('/users/job-titles').list()).items.filter(x=>x.active).map(x=>[x.id,x.name]);
    if(can('settings.machines.read')) next.machine_group_id=(await definitionApi('/settings/machine-groups').list()).items.filter(x=>x.active).map(x=>[x.id,x.name]);
    if(can('users.users.read')) next.user_id=(await allAt(api,'/users/users?limit=100')).items.map(x=>[x.id,x.email]);
   } catch(e){if(e.status===401)onSessionExpired();}
   setLists(next);
  };
  load();
 },[section]);
 // İzni olmayan liste gösterilmez (asıl denetim sunucuda).
 if(!sections.some(([key])=>key===section)) return null;
 const props={onSessionExpired,options:lists};
 return <section aria-label="Tanımlar" className="rounded-2xl border border-stone-200 bg-white p-6">
  <p className="text-sm text-slate-500">Pasife alınan kayıt yeni işlerde seçilemez, eski kayıtlarda görünmeye devam eder. Yalnız hiç kullanılmamış kayıt silinebilir; her değişiklik denetim kaydına yazılır.</p>
  <div className="mt-6">
   {section==='staff'&&<DefinitionList key="staff" title="Personel" path="/users/staff" canUpdate={can('users.staff.update')} {...props}
    description="Her çalışan: ad soyad, sicil no ve görev. Giriş hesabı isteğe bağlı (operatörün hesabı olmayabilir). Telefon, adres gibi kişisel veri tutulmaz. Atölye ekranında işlem yapacak kişiye geçici PIN verin; kişi ilk kullanımda kendi PIN'ini belirler. Kalite onayı veren kişinin görevi Kalite bölümünde olmalı."
    blank={{full_name:'',employee_no:'',job_title_id:'',user_id:''}}
    extra={can('users.staff.pin')?{label:'Atölye PIN',render:(row,reload)=><StaffPin row={row} reload={reload} onSessionExpired={onSessionExpired}/>}:null}
    columns={[{key:'full_name',label:'Ad soyad',max:120},{key:'employee_no',label:'Sicil no',max:30},{key:'job_title_id',label:'Görev',type:'select',optional:false},
     ...(can('users.users.read')?[{key:'user_id',label:'Giriş hesabı',type:'select'}]:[])]}/>}
   {section==='job-titles'&&<DefinitionList key="jt" title="Görevler (Atölye)" path="/users/job-titles" canUpdate={can('users.staff.update')} {...props}
    description="Atölye ekranında PIN'ini giren kişinin görevi, hangi adımda ne yapabileceğini belirler. 'Talaşlı başlatır': talaşlı adımı başlatır ve yeni ayar açar (üretim sorumlusu). 'Talaşlıda çalışır': talaşlı adımda adet girer ve adımı bitirir (operatör). 'Elle adımda çalışır': tesviye, markalama gibi adımı kendi başlatır, adet girer, bitirir. 'Sipariş/sevk': sipariş, fason, dış proses, paketleme ve sevkiyat adımlarını başlatır ve bitirir. Kontrol adımları ve kalite işlemleri bölümü Kalite olan görevlere aittir."
    blank={{name:'',department:'production',starts_machining:false,works_machining:false,works_manual:false,works_lifecycle:false}}
    columns={[{key:'name',label:'Görev'},{key:'department',label:'Bölüm',type:'select',optional:false,options:Object.entries(DEPARTMENTS)},
     {key:'starts_machining',label:'Talaşlı başlatır',type:'checkbox'},{key:'works_machining',label:'Talaşlıda çalışır',type:'checkbox'},
     {key:'works_manual',label:'Elle adımda çalışır',type:'checkbox'},{key:'works_lifecycle',label:'Sipariş/sevk',type:'checkbox'}]}/>}
   {section==='machines'&&<DefinitionList key="m" title="Makine ve ekipman" path="/settings/machines" canUpdate={can('settings.machines.update')} {...props}
    description="FRM-10'daki makine/ekipman no (ör. CNC-002, CMM-001, LZR-001, KMP-05). Tezgâhta tezgâh grubu zorunludur (plandaki Tezgâh listesinde grubunun altında görünür); ölçüm aleti ve diğer ekipmanda seçilmez."
    blank={{code:'',name:'',kind:'machine',machine_group_id:''}}
    columns={[{key:'code',label:'Kod',upper:true,max:30},{key:'name',label:'Ad'},{key:'kind',label:'Tür',type:'select',optional:false,options:Object.entries(KINDS)},
     {key:'machine_group_id',label:'Tezgâh grubu',type:'select'}]}/>}
   {section==='machine-groups'&&<DefinitionList key="mg" title="Tezgâh grupları" path="/settings/machine-groups" canUpdate={can('settings.machines.update')} {...props}
    blank={{code:'',name:''}} columns={[{key:'code',label:'Kod',upper:true,max:20},{key:'name',label:'Ad'}]}/>}
   {section==='operation-types'&&<DefinitionList key="ot" title="İşlem türleri" path="/settings/operation-types" canUpdate={can('settings.operation-types.update')} {...props}
    description="İş emri işlem sırasında seçilen türler. 'İmalat' işaretli tür, yapılış İmalat seçildiğinde; 'Fason' işaretli tür, yapılış Fason seçildiğinde listelenir (en az biri işaretli olmalı). Yapılış Hazır alım olan adımda yalnız sipariş/sevk ve kontrol türleri listelenir. Yeni tür aşağıdan eklenir; kullanılmamış tür silinir, kullanılmış tür pasife alınır. Talaşlı türlerde operasyon föyü doldurulur; 'tezgâh grubu zorunlu' işaretli türde üretime açmadan önce tezgâh grubu seçilmelidir. 'Ölçü alınır' işaretli talaşlı ve kontrol türlerinde planda ölçü tanımlanır; işaretsiz türde (ör. Görsel kontrol) ölçü istenmez. Sistem türlerinin kategorisi değişmez."
    blank={{name:'',category:'manual',requires_machine_group:false,in_house_allowed:true,subcontract_allowed:false,measurable:false}}
    columns={[{key:'name',label:'Ad'},{key:'category',label:'Kategori',type:'select',optional:false,options:Object.entries(CATEGORIES),locked:row=>Boolean(row?.code)},
     {key:'requires_machine_group',label:'Tezgâh grubu zorunlu',type:'checkbox'},{key:'in_house_allowed',label:'İmalat',type:'checkbox'},{key:'subcontract_allowed',label:'Fason',type:'checkbox'},
     {key:'measurable',label:'Ölçü alınır',type:'checkbox'}]}/>}
   {section==='material-prices'&&<DefinitionList key="mp" title="Malzeme fiyatları" path="/settings/material-prices" canUpdate={can('settings.material-prices.update')} {...props}
    description="Teklifte 'Fiyat oluştur' → Malzeme satırında seçilir: Çubuk (Ø çap x boy) veya Levha (kalınlık x en x boy) ölçüsünden hacim × yoğunluk = kg, kg × kg fiyatı = adet başı malzeme maliyeti. Kg fiyatı TL'dir. Fiyat değişince eski teklifler değişmez (fiyat teklife kopyalanır). Ondalık için virgül kullanabilirsiniz."
    blank={{name:'',standard:'',density:'',kg_price:''}}
    columns={[{key:'name',label:'Malzeme (cinsi)'},{key:'standard',label:'Standart'},{key:'density',label:'Yoğunluk (g/cm³)',max:12},{key:'kg_price',label:'Kg fiyatı (TL)',max:16}]}/>}
   {section==='downtime-reasons'&&<DefinitionList key="dr" title="Duruş nedenleri" path="/settings/definitions/downtime-reasons" canUpdate={can('settings.definitions.update')} {...props}
    description="Tezgâh duruş nedenleri (ör. elektrik arızası, takım bekleme). Bakım ekranında arıza bildirilirken seçilir."
    blank={{code:'',name:''}} columns={[{key:'code',label:'Kod',upper:true,max:20},{key:'name',label:'Ad'}]}/>}
   {section==='scrap-reasons'&&<DefinitionList key="sr" title="Hurda nedenleri" path="/settings/definitions/scrap-reasons" canUpdate={can('settings.definitions.update')} {...props}
    description="Hurda / uygunsuzluk nedenleri (ör. ölçü dışı, yüzey hatası, malzeme hatası). Kalite uygunsuzluk kararında seçilir; açıklama yine serbest metindir."
    blank={{code:'',name:''}} columns={[{key:'code',label:'Kod',upper:true,max:20},{key:'name',label:'Ad'}]}/>}
   {section==='quality-requirements'&&<DefinitionList key="qr" title="Kalite şartları (satın alma)" path="/purchasing/quality-requirements" canUpdate={can('purchasing.quality-requirements.manage')} {...props}
    description="Tedarikçiden istenen şartlar. İşaretli kalem türü siparişe eklenince şart kendiliğinden gelir ve sipariş formuna basılır. 'Sertifika beklenir' işaretliyse mal kabulde sertifika no girilmeyince uyarı çıkar. Değişiklik yalnız yeni siparişleri etkiler, eski siparişler aynı kalır. Metinde ___ varsa önce doldurun, sonra etkinleştirin."
    blank={{name:'',for_material:true,for_part:false,for_subcontract:false,for_external_process:false,for_service:false,certificate_required:false,form_row:''}}
    columns={[{key:'name',label:'Şart',max:300,wide:true},{key:'for_material',label:'Malzeme',type:'checkbox'},{key:'for_part',label:'Hazır parça',type:'checkbox'},{key:'for_subcontract',label:'Fason',type:'checkbox'},
     {key:'for_external_process',label:'Dış proses',type:'checkbox'},{key:'for_service',label:'Hizmet',type:'checkbox'},{key:'certificate_required',label:'Sertifika beklenir',type:'checkbox'},
     {key:'form_row',label:'Formdaki satır',type:'select',options:FORM_ROWS,width:'!w-36'}]}/>}
   {section==='process-types'&&<ProcessTypesPage canUpdate={can('settings.process-types.update')} onSessionExpired={onSessionExpired}/>}
  </div>
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — "Tanımlar" ekranları (Adım 10). Her liste ana menüde "Tanımlar" başlığının ayrı alt ekranıdır
 * (definitionSections; ara "Tanımlar" sekmesi yok). Arka planda her
 * liste kendi modülünde ve kendi izniyle (users.staff.*, settings.machines.*, settings.operation-types.*, settings.process-types.*).
 * Satır içi düzenleme, ekleme, pasife alma ve kullanılmamış kaydı silme (K-056). Asıl doğrulama ve yetki backend'dedir.
 */
