import {useListState,useDirtyGuard} from '../../../app/router.jsx';
import {allChoices} from '../../../lib/page-data.js';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Teklif ve müşteri istekleri.
import { listQuotes,getQuote,listQuoteRevisions,getQuoteRevision,getQuoteDocument,createQuote,quoteAction,listCustomers,getCustomer,copyQuote,convertQuote,listMaterialPrices } from '../api.js';
// Çubuk / levha ölçü girişi ve ölçüden ağırlık (siparişle ortak).
import MaterialSize,{ sizeWeight } from '../../../shared/components/material-size.jsx';
import QuoteEmailPanel from '../components/quote-email-panel.jsx';
// Kaydedilmemiş değişiklikler başka ekrana geçince kaybolmasın (bellekte, oturum boyunca).
import { rememberDraft,forgetDraft,restoreDraft } from '../../../shared/unsaved-drafts.js';
// Firma logosu (teklif çıktısının sol üst kutusu).
import logo from '../../../assets/admasol-logo.png';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// İzinler.
import { SALES_PERMISSIONS as P,can } from '../permissions.js';
// Seçenek adları.
const STATUS={draft:'Taslak',sent:'Gönderildi',expired:'Süresi doldu',accepted:'Kabul edildi',rejected:'Reddedildi',cancelled:'İptal'};
const STATUS_STYLE={draft:'bg-stone-100 text-slate-700',sent:'bg-sky-50 text-sky-800',expired:'bg-amber-50 text-amber-800',accepted:'bg-teal-50 text-teal-800',
 rejected:'bg-red-50 text-red-800',cancelled:'bg-stone-100 text-slate-500'};
const LEAD_UNITS={business_day:'iş günü',calendar_day:'takvim günü',week:'hafta'};
const FREIGHT={supplier:'Tarafımıza ait',customer:'Müşteriye ait'};
const COST_KINDS={setup:'CNC hazırlık',machining:'CNC işleme',material:'Malzeme',external_process:'Dış proses',tooling:'Takım',overhead:'Genel gider',other:'Diğer'};
// percent yalnız genel giderde: doğrudan birim maliyetin yüzdesi.
const BASES={per_piece:'Adet başı',per_lot:'Parti (toplam)',percent:'Yüzde (%)'};
// Maliyet türüne göre varsayılan dayanak ve alan adları.
const KIND_DEFAULTS={setup:{basis:'per_lot',quantity:'',labels:['Saat','Saat ücreti']},machining:{basis:'per_piece',quantity:'',labels:['Adet başı saat','Saat ücreti']},
 material:{basis:'per_piece',quantity:'1',labels:['Miktar','Birim tutar']},external_process:{basis:'per_piece',quantity:'1',labels:['Miktar','Birim tutar']},
 tooling:{basis:'per_lot',quantity:'1',labels:['Miktar','Birim tutar']},overhead:{basis:'percent',quantity:'',labels:['Miktar','Birim tutar']},
 other:{basis:'per_piece',quantity:'1',labels:['Miktar','Birim tutar']}};
// Ortak sınıflar.
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='field !px-2 !py-2';
// Etiketli alan.
function Field({label,children,className=''}) {
 return <label className={'text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Sunucu ondalığı → giriş metni ("16.5000" → "16,5").
const toInput=value=>value===null||value===undefined?'':(String(value).includes('.')?String(value).replace(/0+$/,'').replace(/\.$/,''):String(value)).replace('.',',');
// Giriş metni → API ondalığı ("16,5" → "16.5"); binlik ayraç kabul edilmez.
const toDecimal=value=>String(value??'').trim().replace(',','.');
// Gösterim için sayı (yalnız ekranda tahmin; kayıtta sunucu hesaplar).
const num=value=>{const n=Number(toDecimal(value));return Number.isFinite(n)?n:0;};
// Para gösterimi.
const money=(value,currency)=>value===null||value===undefined||value===''?'—':new Intl.NumberFormat('tr-TR',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:4}).format(Number(value));
// Miktar gösterimi.
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
// Tarih gösterimi (YYYY-MM-DD → GG.AA.YYYY).
const day=value=>value?value.split('-').reverse().join('.'):'—';
// Kalemin tahmini birim maliyeti ve önerilen fiyatı (ekranda; kayıtta sunucu hesaplar).
function estimate(line) {
 const qty=num(line.quantity);
 if(!line.cost_components?.length || qty<=0) return {unitCost:null,suggested:null};
 // Doğrudan maliyet × (1 + genel gider yüzdeleri / 100) — sunucudaki hesabın aynısı.
 const direct=line.cost_components.reduce((sum,item)=>sum+(item.basis==='per_piece'?num(item.quantity)*num(item.unit_cost):item.basis==='per_lot'?num(item.quantity)*num(item.unit_cost)/qty:0),0);
 const percent=line.cost_components.reduce((sum,item)=>sum+(item.basis==='percent'?num(item.quantity):0),0);
 const unitCost=direct*(1+percent/100);
 const margin=line.margin_percent===''||line.margin_percent===null?null:num(line.margin_percent);
 return {unitCost,suggested:margin===null?null:Math.round(unitCost*(1+margin/100)*100)/100};
}
// Ayrıntıyı düzenleme formuna çevirir.
function toForm(item) {
 return {currency:item.currency,vat_rate:toInput(item.vat_rate),validity_days:String(item.validity_days),lead_time_value:item.lead_time_value?String(item.lead_time_value):'',
  lead_time_unit:item.lead_time_unit??'business_day',delivery_place:item.delivery_place??'',freight_by:item.freight_by??'',payment_terms:item.payment_terms??'',
  customer_rfq_no:item.customer_rfq_no??'',contact_name:item.contact_name??'',contact_email:item.contact_email??'',notes:item.notes??'',
  lines:item.lines.map(line=>({key:line.id,id:line.id,part_no:line.part_no,description:line.description??'',drawing_revision:line.drawing_revision??'',
   material_grade:line.material_grade??'',material_size:line.material_size??'',
   quantity:toInput(line.quantity),unit_price:toInput(line.unit_price),price_source:line.price_source,margin_percent:toInput(line.margin_percent),
   cost_components:(line.cost_components??[]).map(c=>({kind:c.kind,description:c.description??'',basis:c.basis,quantity:toInput(c.quantity),unit_cost:toInput(c.unit_cost)})),
   open:false}))};
}
// Formu güncelleme gövdesine çevirir. costing: maliyet alanları yalnız izinli kullanıcıda gönderilir.
function toBody(form,version,costing) {
 const text=value=>value.trim()?value.trim():null;
 return {version,currency:form.currency,vat_rate:toDecimal(form.vat_rate),validity_days:Number(form.validity_days),
  lead_time_value:form.lead_time_value?Number(form.lead_time_value):null,lead_time_unit:form.lead_time_value?form.lead_time_unit:null,
  delivery_place:text(form.delivery_place),freight_by:form.freight_by||null,payment_terms:text(form.payment_terms),customer_rfq_no:text(form.customer_rfq_no),
  contact_name:text(form.contact_name),contact_email:text(form.contact_email),notes:text(form.notes),
  lines:form.lines.map(line=>({...(line.id?{id:line.id}:{}),part_no:line.part_no,description:text(line.description),drawing_revision:text(line.drawing_revision),
   material_grade:text(line.material_grade??''),material_size:text(line.material_size??''),quantity:toDecimal(line.quantity),price_source:line.price_source,...(line.price_source==='manual'?{unit_price:toDecimal(line.unit_price)||'0'}:{}),
   ...(costing?{margin_percent:line.margin_percent===''?null:toDecimal(line.margin_percent),
    cost_components:line.cost_components.map(c=>({kind:c.kind,...(c.description.trim()?{description:c.description.trim()}:{}),basis:c.basis,quantity:toDecimal(c.quantity),
     unit_cost:c.basis==='percent'?'0':toDecimal(c.unit_cost)}))}:{})}))};
}
// Excel/RFQ hücresindeki sayıyı API ondalığına çevirir: para işaretleri atılır; virgül varsa nokta binlik ayracıdır.
function pastedNumber(value) {
 let text=String(value??'').replace(/[\s$€₺]|TL|USD|EUR/gi,'');
 // "1.234,50" → 1234.50; virgülsüz "1.280" / "12.500.000" binlik gruplu sayılır (Türkçe Excel); "3.5" ondalıktır.
 if(text.includes(',')) text=text.replace(/\./g,'').replace(',','.');
 else if(/^[1-9][0-9]{0,2}(\.[0-9]{3})+$/.test(text)) text=text.replace(/\./g,'');
 return /^[0-9]+(\.[0-9]+)?$/.test(text)?text:null;
}
// Yapıştırılan tabloyu kalemlere çevirir. Sütun sayısına göre: 2 → parça no, adet; 3 → + açıklama; 4 → + resim rev.; 5+ → + birim fiyat.
// Adedi sayı olmayan satırlar (başlık vb.) atlanır.
function parsePastedLines(text) {
 const rows=String(text).split(/\r?\n/).map(row=>row.split(row.includes('\t')?'\t':';').map(cell=>cell.trim())).filter(row=>row.some(Boolean));
 const lines=[],skipped=[];
 for(const [index,cells] of rows.entries()) {
  const n=cells.length;
  const [part,description,revision,qty,price]=n<=2?[cells[0],'','',cells[1],'']:n===3?[cells[0],cells[1],'',cells[2],'']:n===4?[cells[0],cells[1],cells[2],cells[3],'']:cells;
  const quantity=pastedNumber(qty), unitPrice=price?pastedNumber(price):'';
  if(!part || !quantity || Number(quantity)<=0 || unitPrice===null) {skipped.push(index+1);continue;}
  lines.push({part_no:part.slice(0,100),description:(description??'').slice(0,500),drawing_revision:(revision??'').slice(0,30),quantity:quantity.replace('.',','),unit_price:unitPrice?unitPrice.replace('.',','):''});
 }
 return {lines,skipped};
}
// RFQ kalemlerini Excel'den yapıştırma.
function PasteLines({remaining,onAdd,onCancel}) {
 const [text,setText]=useState('');
 const {lines,skipped}=parsePastedLines(text);
 const accepted=lines.slice(0,remaining);
 return <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
  <h4 className="text-sm font-semibold">Excel'den kalem yapıştır</h4>
  <p className="text-xs text-slate-600">Excel'de satırları seçip kopyalayın ve aşağıya yapıştırın. Sütun sırası: <strong>Parça no · Açıklama · Resim rev. · Adet · Birim fiyat</strong>.
   2 sütunda parça no ve adet, 3 sütunda açıklama, 4 sütunda resim revizyonu da alınır. Başlık satırı otomatik atlanır; fiyatı boş kalemler taslakta 0 olarak kaydedilir.</p>
  <textarea className="field font-mono" rows={6} value={text} onChange={e=>setText(e.target.value)} placeholder={'198454\tGövde\tC\t280\n204750\tBurç\t\t280'}/>
  {text.trim()&&<p className="text-sm">{accepted.length} kalem eklenecek{skipped.length>0&&<>; {skipped.length} satır atlandı (satır {skipped.slice(0,8).join(', ')}{skipped.length>8?'…':''}: parça no veya adet okunamadı)</>}
   {lines.length>remaining&&<span className="text-amber-700"> · Teklif en çok 100 kalem alır; fazlası eklenmez.</span>}</p>}
  {accepted.length>0&&<div className="max-h-48 overflow-auto"><table className="w-full text-left text-xs"><thead className="text-slate-500"><tr><th className="pr-2">Parça no</th><th className="pr-2">Açıklama</th><th className="pr-2">Rev.</th><th className="pr-2">Adet</th><th>Birim fiyat</th></tr></thead>
   <tbody>{accepted.map((line,i)=><tr key={i}><td className="pr-2 font-mono">{line.part_no}</td><td className="pr-2">{line.description}</td><td className="pr-2">{line.drawing_revision}</td><td className="pr-2">{line.quantity}</td><td>{line.unit_price||'—'}</td></tr>)}</tbody></table></div>}
  <div className="flex gap-2"><button type="button" className={button} disabled={!accepted.length} onClick={()=>onAdd(accepted)}>Kalemleri ekle</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </div>;
}
// Malzeme maliyet satırı (K-098, K-102): kalemdeki malzeme cinsi ve ham ölçü + Tanımlar → Malzeme fiyatları (yoğunluk, kg fiyatı) → ağırlık (kg, adet başı) ve tutar.
// Cins fiyat listesinde adıyla aranır (büyük/küçük harf duyarsız). Satırın açıklaması "<cins> · <ölçü>" olarak yazılır. Liste fiyatları TL'dir.
const kgText=kg=>String(Math.max(Math.round(kg*10000)/10000,0.0001)).replace('.',',');
const findMaterial=(materials,name)=>{const key=(name??'').trim().toLocaleLowerCase('tr-TR');return key?materials.find(m=>m.name.trim().toLocaleLowerCase('tr-TR')===key)??null:null;};
// Kalemin malzemesinden maliyet satırının hesaplanan değerleri (hesaplanamıyorsa null).
function materialCost(line,materials,currency) {
 const material=findMaterial(materials,line.material_grade), size=(line.material_size??'').trim();
 if(currency!=='TRY' || !material || !size) return null;
 const kg=sizeWeight(size,material.density);
 return kg===null?null:{material,kg,description:[material.name,size].join(' · ').slice(0,200),quantity:kgText(kg),unit_cost:String(material.kg_price).replace('.',',')};
}
// Kalem değişince (cins, ölçü, yeni malzeme satırı) malzeme maliyet satırları yeniden yazılır; hesaplanamıyorsa elle girilen değer kalır.
export function syncMaterialRows(line,materials,currency) {
 const cost=materialCost(line,materials,currency);
 if(!cost) return line;
 return {...line,cost_components:line.cost_components.map(c=>c.kind==='material'?{...c,description:cost.description,quantity:cost.quantity,unit_cost:cost.unit_cost}:c)};
}
// Fiyat oluştur → Malzeme satırı: malzeme Tanımlar → Malzeme fiyatları listesinden seçilir, biçim ve ölçü (Çubuk / Levha) girilir;
// seçim kalemin malzeme cinsi ve ölçüsü olarak saklanır (siparişe geçer). Ağırlık, kg fiyatı ve tutar listeden hesaplanır.
function MaterialCalc({line,materials,currency,disabled,onChange}) {
 const cost=materialCost(line,materials,currency);
 const grade=(line.material_grade??'').trim(), size=(line.material_size??'').trim(), listed=findMaterial(materials,grade);
 let message;
 if(!grade||!size) message=<span className="text-slate-500">Malzemeyi ve ölçüyü seçin; ağırlık ve tutar Malzeme fiyatları listesinden hesaplanır.</span>;
 else if(currency!=='TRY') message=<span className="text-amber-700">Malzeme fiyatları TL'dir; teklif TL olmadığı için ağırlık ve birim tutarı elle girin.</span>;
 else if(!listed) message=<span className="text-amber-700">"{grade}" Tanımlar → Malzeme fiyatları listesinde yok veya pasif; ağırlık ve kg fiyatını elle girin.</span>;
 else if(!cost) message=<span className="text-amber-700">Ölçü çubuk (Ø çap x boy) veya levha (kalınlık x en x boy) biçiminde olmalı; serbest ölçüde ağırlığı elle girin.</span>;
 else message=<>Ağırlık: <strong>{cost.kg.toLocaleString('tr-TR',{maximumFractionDigits:4})} kg</strong> × {String(cost.material.kg_price).replace('.',',')} TL/kg
  <span className="text-slate-500"> ({String(cost.material.density).replace('.',',')} g/cm³)</span></>;
 return <div className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 bg-white p-2">
  <Field label="Malzeme (Malzeme fiyatları listesinden)"><select className={small+' !w-auto'} value={listed?.name??grade} disabled={disabled}
   onChange={e=>onChange({...line,material_grade:e.target.value})}>
   <option value="">Seçin…</option>
   {grade&&!listed&&<option value={grade}>{grade} (listede yok)</option>}
   {materials.map(m=><option key={m.id} value={m.name}>{m.name}{m.standard?` (${m.standard})`:''} — {String(m.density).replace('.',',')} g/cm³ · {String(m.kg_price).replace('.',',')} TL/kg</option>)}</select></Field>
  <Field label="Biçim ve ölçü"><MaterialSize value={line.material_size??''} disabled={disabled} onChange={material_size=>onChange({...line,material_size})}/></Field>
  <p className="pb-2 text-sm">{message}</p>
 </div>;
}
// Kalemin fiyat oluşturma bölümü (yalnız maliyet izniyle).
function Costing({line,currency,materials=[],disabled,onChange}) {
 const set=(key,value)=>onChange({...line,[key]:value});
 const setRow=(index,key,value)=>set('cost_components',line.cost_components.map((row,i)=>i!==index?row:key==='kind'?{...row,kind:value,basis:KIND_DEFAULTS[value].basis,...(KIND_DEFAULTS[value].basis==='percent'?{unit_cost:''}:{})}:{...row,[key]:value}));
 const {unitCost,suggested}=estimate(line);
 return <div className="space-y-3 rounded-lg bg-stone-50 p-3">
  {line.cost_components.map((row,index)=>{const listed=row.kind==='material'&&materialCost(line,materials,currency)!==null;
   const labels=listed?['Ağırlık (kg)','Kg fiyatı']:KIND_DEFAULTS[row.kind].labels;return <div key={index} className="grid gap-2 sm:grid-cols-12">
   <Field label="Tür" className="sm:col-span-2"><select className={small} value={row.kind} disabled={disabled} onChange={e=>setRow(index,'kind',e.target.value)}>
    {Object.entries(COST_KINDS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
   <Field label={['external_process','other'].includes(row.kind)?'Açıklama (zorunlu)':'Açıklama'} className="sm:col-span-3"><input className={small} value={row.description} maxLength={200}
    required={['external_process','other'].includes(row.kind)} disabled={disabled} placeholder={row.kind==='external_process'?'Kaplama, ısıl işlem, NDT…':''} onChange={e=>setRow(index,'description',e.target.value)}/></Field>
   <Field label="Dayanak" className="sm:col-span-2"><select className={small} value={row.basis} disabled={disabled} onChange={e=>setRow(index,'basis',e.target.value)}>
    {Object.entries(BASES).filter(([value])=>value!=='percent'||row.kind==='overhead').map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
   {row.basis==='percent'
    ?<Field label="Doğrudan maliyetin yüzdesi (%)" className="sm:col-span-4"><input className={small} inputMode="decimal" value={row.quantity} required disabled={disabled} onChange={e=>setRow(index,'quantity',e.target.value)}/></Field>
    :<><Field label={labels[0]} className="sm:col-span-2"><input className={small} inputMode="decimal" value={row.quantity} required disabled={disabled} onChange={e=>setRow(index,'quantity',e.target.value)}/></Field>
     <Field label={labels[1]+' ('+currency+')'} className="sm:col-span-2"><input className={small} inputMode="decimal" value={row.unit_cost} required disabled={disabled} onChange={e=>setRow(index,'unit_cost',e.target.value)}/></Field></>}
   <div className="flex items-end"><button type="button" className={ghost} disabled={disabled} aria-label="Maliyet satırını kaldır" onClick={()=>set('cost_components',line.cost_components.filter((_,i)=>i!==index))}>×</button></div>
   {row.kind==='material'&&<div className="sm:col-span-12"><MaterialCalc line={line} materials={materials} currency={currency} disabled={disabled} onChange={onChange}/></div>}
  </div>;})}
  <div className="flex flex-wrap items-end gap-3">
   {line.cost_components.length<20&&<select className={small+' !w-auto'} disabled={disabled} value="" onChange={e=>{if(!e.target.value)return;const d=KIND_DEFAULTS[e.target.value];
    set('cost_components',[...line.cost_components,{kind:e.target.value,description:'',basis:d.basis,quantity:d.quantity,unit_cost:''}]);}}>
    <option value="">+ Maliyet satırı ekle…</option>{Object.entries(COST_KINDS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>}
   <Field label="Kâr oranı (%)"><input className={small+' !w-28'} inputMode="decimal" value={line.margin_percent} disabled={disabled} onChange={e=>set('margin_percent',e.target.value)}/></Field>
   <p className="text-sm">Birim maliyet: <strong>{unitCost===null?'—':money(unitCost,currency)}</strong> · Önerilen fiyat: <strong>{suggested===null?'—':money(suggested,currency)}</strong>
    <span className="block text-xs text-slate-500">Ekrandaki değer tahmindir; kayıtta sunucu hesaplar ve kuruşa yuvarlar.</span></p>
   {line.price_source==='calculated'
    ?<button type="button" className={ghost} disabled={disabled} onClick={()=>onChange({...line,price_source:'manual',unit_price:suggested===null?line.unit_price:String(suggested).replace('.',',')})}>Elle fiyata geç</button>
    :<button type="button" className={ghost} disabled={disabled||suggested===null} onClick={()=>onChange({...line,price_source:'calculated'})}>Önerilen fiyatı kullan</button>}
  </div>
 </div>;
}
// Durum karar formu (kabul / ret / iptal).
function Decision({action,busy,onSubmit,onCancel}) {
 const [reason,setReason]=useState(''),[reference,setReference]=useState(''),[note,setNote]=useState('');
 const accept=action==='accept';
 const title={accept:'Müşteri kabulünü kaydet',reject:'Müşteri reddini kaydet',cancel:'Teklifi iptal et'}[action];
 return <form onSubmit={e=>{e.preventDefault();onSubmit(accept?{reference:reference.trim()||null,note:note.trim()||null}:{reason});}} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
  <h4 className="text-sm font-semibold">{title}</h4>
  {accept?<div className="grid gap-3 sm:grid-cols-2">
   <Field label="Kabul dayanağı (isteğe bağlı)"><input className="field" value={reference} maxLength={100} disabled={busy} placeholder="ör. 12.11 tarihli e-posta, RFQ no" onChange={e=>setReference(e.target.value)}/>
    <span className="mt-1 block text-xs text-slate-500">Müşterinin kabulünü neye dayanarak kaydettiğiniz. Müşteri PO numarası siparişe dönüştürürken ayrıca istenir.</span></Field>
   <Field label="Not (isteğe bağlı)"><input className="field" value={note} maxLength={1000} disabled={busy} onChange={e=>setNote(e.target.value)}/></Field>
  </div>:<Field label="Gerekçe (zorunlu)" className="block"><textarea className="field" rows={2} value={reason} maxLength={1000} required disabled={busy} onChange={e=>setReason(e.target.value)}/></Field>}
  <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} disabled={busy} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Siparişe dönüştürme formu: müşteri sipariş no (PO) ve siparişe girecek kalemler.
function ConvertForm({quote,busy,onSubmit,onCancel}) {
 const [po,setPo]=useState(''),[selected,setSelected]=useState(quote.lines.map(line=>line.id));
 const toggle=id=>setSelected(selected.includes(id)?selected.filter(x=>x!==id):[...selected,id]);
 return <form onSubmit={e=>{e.preventDefault();onSubmit({customer_po:po.trim(),...(selected.length<quote.lines.length?{quote_line_ids:quote.lines.filter(l=>selected.includes(l.id)).map(l=>l.id)}:{})});}}
  className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
  <h4 className="text-sm font-semibold">Siparişe dönüştür</h4>
  <Field label="Müşteri sipariş no (PO) — henüz gelmediyse boş bırakın" className="block max-w-sm"><input className="field" value={po} maxLength={100} placeholder="PO bekleniyor" disabled={busy} onChange={e=>setPo(e.target.value)}/></Field>
  {!po.trim()&&<p className="text-xs text-amber-700">PO'suz sipariş onaylanıp üretime alınabilir; PO sonradan sipariş ekranından girilir, girilene kadar sevk edilemez.</p>}
  <fieldset className="space-y-1 text-sm"><legend className="mb-1 font-medium">Siparişe girecek kalemler</legend>
   {quote.lines.map(line=><label key={line.id} className="flex items-center gap-2"><input type="checkbox" checked={selected.includes(line.id)} disabled={busy} onChange={()=>toggle(line.id)}/>
    <span>{line.line_no}. <span className="font-mono">{line.part_no}</span> — {quantity(line.quantity)} adet{Number(line.ordered_quantity)>0&&<span className="text-amber-700"> (daha önce sipariş edilen: {quantity(line.ordered_quantity)})</span>}</span></label>)}</fieldset>
  <p className="text-xs text-slate-500">Taslak sipariş açılır; adet, termin, kafile no, malzeme ve dış prosesler sipariş ekranında girilir.</p>
  <div className="flex gap-2"><button className={button} disabled={busy||!selected.length}>Taslak sipariş aç</button><button type="button" className={ghost} disabled={busy} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Teklif ekranı: başlık, kalemler, fiyat oluşturma, durum eylemleri, revizyon geçmişi.
function QuoteEditor({id,user,onBack,onPrint,onSessionExpired,onOpenQuote,onOpenOrder}) {
 const [item,setItem]=useState(null),[form,setForm]=useState(null),[saved,setSaved]=useState(''),[revisions,setRevisions]=useState([]),[contacts,setContacts]=useState([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[decision,setDecision]=useState(null),[pasting,setPasting]=useState(false),[converting,setConverting]=useState(false);
 const keys=useRef(commandKeys());
 const [mailBusy,setMailBusy]=useState(false);
 const costing=can(user,P.quotesCosting);
 // Fiyat oluşturmada malzeme listesi (K-098; yalnız maliyet izniyle).
 const [materials,setMaterials]=useState([]);
 useEffect(()=>{if(costing)listMaterialPrices().then(data=>setMaterials(data.items.filter(m=>m.active!==false))).catch(()=>setMaterials([]));},[costing]);// maliyet izniyle
 // Yükleme: ayrıntı ve revizyonlar.
 async function load() {
  try {
   const [detail,history]=await Promise.all([getQuote(id),listQuoteRevisions(id)]);
   const next=toForm(detail.item), base=JSON.stringify(next), draft=restoreDraft('quote:'+id,{version:detail.item.version,base});
   setItem(detail.item);setForm(draft?.form??next);setSaved(base);setRevisions(history.items);
   if(draft?.form) setNotice('Kaydedilmemiş değişiklikleriniz geri yüklendi. Kaydetmeyi unutmayın.');
   if(draft?.stale) setNotice('Teklif siz başka ekrandayken değişti; kaydedilmemiş değişiklikleriniz uygulanamadı, son hâli gösteriliyor.');
  } catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// id değişince yeniden yükle
 // Form her değiştiğinde kaydedilmemiş hâli bellekte tutulur (kaydedilince / geri alınınca silinir).
 useDirtyGuard(Boolean(item&&form&&JSON.stringify(form)!==saved));
 useEffect(()=>{if(item&&form) rememberDraft('quote:'+id,{version:item.version,base:saved,form});},[form,saved,item?.version]);// form değişince
 // Müşterinin yetkilileri (müşteri okuma izni varsa; seçim kolaylığı).
 useEffect(()=>{if(!item||!can(user,P.customersRead))return;getCustomer(item.customer.id).then(data=>setContacts(data.item.party.contacts)).catch(()=>setContacts([]));},[item?.customer.id]);
 // Komut çalıştırır; başarıda yeniden yükler.
 async function run(action,body,message) {
  setBusy(true);setError('');setNotice('');
  try {await quoteAction(id,action,body,keys.current.keyFor({action,body}));keys.current.reset();forgetDraft('quote:'+id);setDecision(null);setNotice(message);await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 }
 // Yeni kayıt açan komutlar (kopya teklif, taslak sipariş): başarıda ilgili ekran açılır.
 async function create(work,open) {
  setBusy(true);setError('');setNotice('');
  try {const result=await work();keys.current.reset();open(result.item.id);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 if(!item||!form) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-sm text-slate-500">{error||'Teklif getiriliyor…'}</p></section>;
 const editable=item.status==='draft'&&can(user,P.quotesUpdate);
 const dirty=JSON.stringify(form)!==saved;
 const controlsBusy=busy||mailBusy;
 const disabled=controlsBusy||!editable;
 const set=(key,value)=>setForm({...form,[key]:value});
 const setLine=(index,line)=>set('lines',form.lines.map((row,i)=>i===index?syncMaterialRows(line,materials,form.currency):row));
 const moveLine=(index,delta)=>{const lines=[...form.lines];const [row]=lines.splice(index,1);lines.splice(index+delta,0,row);set('lines',lines);};
 // Ekrandaki tahmini toplamlar (kayıtta sunucu hesaplar).
 const linePrice=line=>line.price_source==='calculated'?(estimate(line).suggested??num(line.unit_price)):num(line.unit_price);
 const subtotal=form.lines.reduce((sum,line)=>sum+Math.round(num(line.quantity)*linePrice(line)*100)/100,0), vat=Math.round(subtotal*num(form.vat_rate))/100;
 const save=event=>{event.preventDefault();run('update',toBody(form,item.version,costing),'Teklif kaydedildi.');};
 return <section className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><button type="button" onClick={onBack} disabled={mailBusy} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Teklifler</button>
    <h2 className="mt-2 text-xl font-semibold"><span className="font-mono">{item.number}</span>{item.revision>0&&<span className="ml-2 text-base text-slate-500">R{item.revision}</span>}
     <span className={'ml-3 rounded-full px-2.5 py-1 align-middle text-xs font-medium '+STATUS_STYLE[item.display_status]}>{STATUS[item.display_status]}</span></h2>
    <p className="mt-1 text-sm text-slate-500">{item.customer.code} · {item.customer.name} · Hazırlayan: {item.prepared_by.name}{item.quote_date&&<> · Teklif tarihi {day(item.quote_date)}, geçerlilik {day(item.valid_until)}</>}</p></div>
   <button type="button" className={ghost} disabled={controlsBusy} onClick={()=>onPrint(()=>getQuoteDocument(id))}>{item.status==='draft'?'Ön izleme / yazdır':'Yazdır'}</button>
  </div>
  {item.decision&&<p className="rounded-lg bg-stone-50 p-3 text-sm">{STATUS[item.status]}: {new Date(item.decision.at).toLocaleString('tr-TR')} · {item.decision.by.name}
   {item.decision.reference&&<> · Kabul dayanağı: {item.decision.reference}</>}{item.decision.reason&&<> · {item.decision.reason}</>}</p>}
  <form onSubmit={save} className="space-y-6">
   {/* Başlık alanları. */}
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="Müşteri talep no (RFQ)"><input className="field" value={form.customer_rfq_no} maxLength={100} disabled={disabled} onChange={e=>set('customer_rfq_no',e.target.value)}/></Field>
    <Field label="Müşteri ilgili kişi">{contacts.length>0&&editable
     ?<select className="field" value={form.contact_name} onChange={e=>{const c=contacts.find(x=>x.name===e.target.value);setForm({...form,contact_name:e.target.value,contact_email:c?.email??form.contact_email});}}>
      <option value="">—</option>{contacts.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}{form.contact_name&&!contacts.some(c=>c.name===form.contact_name)&&<option value={form.contact_name}>{form.contact_name}</option>}</select>
     :<input className="field" value={form.contact_name} maxLength={120} disabled={disabled} onChange={e=>set('contact_name',e.target.value)}/>}</Field>
    <Field label="İlgili kişi e-posta"><input className="field" type="email" value={form.contact_email} maxLength={254} disabled={disabled} onChange={e=>set('contact_email',e.target.value)}/></Field>
    <Field label="Para birimi"><select className="field" value={form.currency} disabled={disabled} onChange={e=>set('currency',e.target.value)}>{['TRY','USD','EUR'].map(c=><option key={c}>{c}</option>)}</select></Field>
    <Field label="KDV oranı (%)"><input className="field" inputMode="decimal" value={form.vat_rate} required disabled={disabled} onChange={e=>set('vat_rate',e.target.value)}/></Field>
    <Field label="Geçerlilik (gün)"><input className="field" type="number" min={1} max={365} value={form.validity_days} required disabled={disabled} onChange={e=>set('validity_days',e.target.value)}/></Field>
    <Field label="Termin"><div className="flex gap-2"><input className="field !w-24" type="number" min={1} max={1000} value={form.lead_time_value} disabled={disabled} onChange={e=>set('lead_time_value',e.target.value)}/>
     <select className="field" value={form.lead_time_unit} disabled={disabled} onChange={e=>set('lead_time_unit',e.target.value)}>{Object.entries(LEAD_UNITS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div></Field>
    <Field label="Nakliye"><select className="field" value={form.freight_by} disabled={disabled} onChange={e=>set('freight_by',e.target.value)}><option value="">—</option>{Object.entries(FREIGHT).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
    <Field label="Teslimat yeri" className="lg:col-span-2"><input className="field" value={form.delivery_place} maxLength={200} disabled={disabled} onChange={e=>set('delivery_place',e.target.value)}/></Field>
    <Field label="Ödeme koşulları" className="lg:col-span-2"><input className="field" value={form.payment_terms} maxLength={300} disabled={disabled} onChange={e=>set('payment_terms',e.target.value)}/></Field>
   </div>
   {/* Kalemler. */}
   <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Parça no</th><th className="py-2 pr-2">Açıklama</th>
     <th className="py-2 pr-2">Resim rev.</th><th className="py-2 pr-2">Adet</th><th className="py-2 pr-2">Birim fiyat ({form.currency})</th><th className="py-2 pr-2 text-right">Toplam</th><th className="py-2"><span className="sr-only">İşlemler</span></th></tr></thead>
    <tbody>{form.lines.map((line,index)=>[
     <tr key={line.key} className="border-b border-stone-100 align-top">
      <td className="py-2 pr-2 pt-4">{index+1}</td>
      <td className="py-2 pr-2"><input className={small} value={line.part_no} maxLength={100} required disabled={disabled} onChange={e=>setLine(index,{...line,part_no:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small} value={line.description} maxLength={500} disabled={disabled} onChange={e=>setLine(index,{...line,description:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small+' !w-20'} value={line.drawing_revision} maxLength={30} disabled={disabled} onChange={e=>setLine(index,{...line,drawing_revision:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small+' !w-24'} inputMode="decimal" value={line.quantity} required disabled={disabled} onChange={e=>setLine(index,{...line,quantity:e.target.value})}/>
       {Number(item.lines.find(l=>l.id===line.id)?.ordered_quantity)>0&&<span className="mt-1 block text-xs text-teal-700">sipariş: {quantity(item.lines.find(l=>l.id===line.id).ordered_quantity)}</span>}</td>
      <td className="py-2 pr-2">{line.price_source==='calculated'
       ?<div className="pt-2"><span className="font-medium">{money(estimate(line).suggested??num(line.unit_price),form.currency)}</span><span className="block text-xs text-teal-700">hesaplanan</span></div>
       :<input className={small+' !w-28'} inputMode="decimal" value={line.unit_price} required disabled={disabled} onChange={e=>setLine(index,{...line,unit_price:e.target.value})}/>}</td>
      <td className="py-2 pr-2 pt-4 text-right">{money(Math.round(num(line.quantity)*linePrice(line)*100)/100,form.currency)}</td>
      <td className="whitespace-nowrap py-2">
       {costing&&<button type="button" className={ghost} onClick={()=>setLine(index,{...line,open:!line.open})} aria-expanded={line.open}>{line.open?'Kapat':'Fiyat oluştur'}{line.cost_components.length>0&&!line.open?' •':''}</button>}
       {editable&&<><button type="button" className={ghost+' ml-1'} disabled={controlsBusy||index===0} aria-label="Yukarı taşı" onClick={()=>moveLine(index,-1)}>↑</button>
        <button type="button" className={ghost+' ml-1'} disabled={controlsBusy||index===form.lines.length-1} aria-label="Aşağı taşı" onClick={()=>moveLine(index,1)}>↓</button>
        <button type="button" className={ghost+' ml-1'} disabled={controlsBusy} aria-label="Kalemi sil" onClick={()=>set('lines',form.lines.filter((_,i)=>i!==index))}>×</button></>}
      </td>
     </tr>,
     // Malzeme "Fiyat oluştur → Malzeme" satırında seçilir; kalemde yalnız özeti görünür.
     (line.material_grade||line.material_size)?<tr key={line.key+'-material'} className="border-b border-stone-100"><td/><td colSpan={7} className="pb-2 text-xs text-slate-500">
       Malzeme: {[line.material_grade,line.material_size].filter(Boolean).join(' · ')}</td></tr>:null,
     costing&&line.open&&<tr key={line.key+'-cost'} className="border-b border-stone-100"><td/><td colSpan={7} className="pb-3"><Costing line={line} currency={form.currency} materials={materials} disabled={disabled} onChange={next=>setLine(index,next)}/></td></tr>,
    ])}</tbody>
   </table></div>
   {editable&&form.lines.length<100&&<div className="flex flex-wrap gap-2">
    <button type="button" className={ghost} disabled={controlsBusy} onClick={()=>set('lines',[...form.lines,{key:'new-'+crypto.randomUUID(),part_no:'',description:'',drawing_revision:'',material_grade:'',material_size:'',quantity:'',unit_price:'',price_source:'manual',margin_percent:'',cost_components:[],open:false}])}>+ Kalem ekle</button>
    {!pasting&&<button type="button" className={ghost} disabled={controlsBusy} onClick={()=>setPasting(true)}>Excel'den yapıştır</button>}</div>}
   {editable&&pasting&&<PasteLines remaining={100-form.lines.length} onCancel={()=>setPasting(false)}
    onAdd={lines=>{set('lines',[...form.lines,...lines.map(line=>({...line,key:'new-'+crypto.randomUUID(),price_source:'manual',margin_percent:'',cost_components:[],open:false}))]);setPasting(false);
     setNotice(lines.length+' kalem eklendi. Kontrol edip kaydedin.');}}/>}
   {!form.lines.length&&<p className="text-sm text-slate-500">Teklifte kalem yok.</p>}
   {/* Toplamlar. */}
   <dl className="ml-auto grid max-w-sm grid-cols-2 gap-x-6 gap-y-1 text-sm">
    <dt className="text-slate-500">Genel toplam</dt><dd className="text-right font-semibold">{money(dirty?subtotal:item.subtotal,form.currency)}</dd>
    <dt className="text-slate-500">KDV (%{form.vat_rate||0})</dt><dd className="text-right">{money(dirty?vat:item.vat_amount,form.currency)}</dd>
    <dt className="text-slate-500">KDV dahil</dt><dd className="text-right font-semibold">{money(dirty?subtotal+vat:item.total,form.currency)}</dd>
    {dirty&&<dd className="col-span-2 text-right text-xs text-amber-700">Kaydedilmemiş değişiklik var; tutarlar tahmindir.</dd>}
   </dl>
   <Field label="Ek bilgi" className="block"><textarea className="field" rows={4} value={form.notes} maxLength={4000} disabled={disabled} onChange={e=>set('notes',e.target.value)}/></Field>
   {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
   {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
   {/* Eylemler. */}
   <div className="flex flex-wrap gap-2">
    {editable&&<button className={button} disabled={controlsBusy||!dirty}>{busy?'Kaydediliyor…':'Kaydet'}</button>}
    {editable&&dirty&&<button type="button" className={ghost} disabled={controlsBusy} onClick={()=>{if(window.confirm('Kaydedilmemiş değişiklikler geri alınsın mı?')){setForm(JSON.parse(saved));setNotice('');}}}>Değişiklikleri geri al</button>}
    {item.status==='draft'&&can(user,P.quotesSend)&&<button type="button" className={button} disabled={controlsBusy||dirty} title={dirty?'Önce kaydedin':''}
     onClick={()=>run('send',{version:item.version},'Teklif sürümü donduruldu. E-posta ayrıca gönderilir; harici gönderim ticari kayıt olarak korunur.')}>Sürümü dondur / gönderildi işaretle</button>}
    {['sent','rejected'].includes(item.status)&&can(user,P.quotesRevise)&&<button type="button" className={ghost} disabled={controlsBusy}
     onClick={()=>run('revise',{version:item.version},`Teklif R${item.revision+1} olarak düzenlemeye açıldı.`)}>Revize et</button>}
    {item.status==='sent'&&can(user,P.quotesAccept)&&<button type="button" className={ghost} disabled={controlsBusy||item.display_status==='expired'} title={item.display_status==='expired'?'Süresi dolmuş teklif kabul edilemez; revize edin.':''} onClick={()=>setDecision('accept')}>Kabul edildi</button>}
    {item.status==='sent'&&can(user,P.quotesReject)&&<button type="button" className={ghost} disabled={controlsBusy} onClick={()=>setDecision('reject')}>Reddedildi</button>}
    {['draft','sent'].includes(item.status)&&can(user,P.quotesCancel)&&<button type="button" className={ghost} disabled={controlsBusy} onClick={()=>setDecision('cancel')}>İptal et</button>}
    {item.status==='accepted'&&can(user,P.ordersCreate)&&!converting&&<button type="button" className={button} disabled={controlsBusy} onClick={()=>setConverting(true)}>Siparişe dönüştür</button>}
    {can(user,P.quotesCreate)&&<button type="button" className={ghost} disabled={controlsBusy} title="Aynı müşteriye yeni taslak teklif (tekrar eden işler için)"
     onClick={()=>create(()=>copyQuote(id,keys.current.keyFor({action:'copy',id})),onOpenQuote)}>Teklifi kopyala</button>}
    {item.status==='draft'&&dirty&&<span className="self-center text-xs text-slate-500">Göndermeden önce kaydedin.</span>}
   </div>
  </form>
  {decision&&<Decision action={decision} busy={busy} onCancel={()=>setDecision(null)}
   onSubmit={extra=>run(decision,{version:item.version,...extra},{accept:'Müşteri kabulü kaydedildi.',reject:'Ret kaydedildi.',cancel:'Teklif iptal edildi.'}[decision])}/>}
  {converting&&<ConvertForm quote={item} busy={busy} onCancel={()=>setConverting(false)}
   onSubmit={body=>create(()=>convertQuote(id,body,keys.current.keyFor({action:'convert',body})),onOpenOrder)}/>}
  {can(user,P.quotesSend)&&can(user,P.quotesEmail)&&<QuoteEmailPanel key={item.id} quote={item} canResolve={can(user,P.quotesEmailResolve)} disabled={busy} onBusyChange={setMailBusy} onSessionExpired={onSessionExpired}/>}
  {/* Bu tekliften doğan siparişler. */}
  {item.orders?.length>0&&<div><h3 className="text-sm font-semibold">Siparişler</h3>
   <ul className="mt-2 divide-y divide-stone-100 text-sm">{item.orders.map(order=><li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
    <span>{order.work_order_number&&<span className="mr-2 font-mono">{order.work_order_number}</span>}PO {order.customer_po??'bekleniyor'} · {{draft:'Taslak',confirmed:'Onaylandı',completed:'Tamamlandı',cancelled:'İptal'}[order.status]}</span>
    {onOpenOrder&&<button type="button" className={ghost} onClick={()=>onOpenOrder(order.id)}>Aç</button>}</li>)}</ul></div>}
  {/* Revizyon geçmişi. */}
  {revisions.length>0&&<div><h3 className="text-sm font-semibold">Gönderilen sürümler</h3>
   <ul className="mt-2 divide-y divide-stone-100 text-sm">{revisions.map(rev=><li key={rev.revision} className="flex flex-wrap items-center justify-between gap-3 py-2">
    <span><span className="font-mono">R{rev.revision}</span> · {new Date(rev.sent_at).toLocaleString('tr-TR')} · {rev.sent_by.name} · {money(rev.total,rev.currency)} (KDV dahil)</span>
    <button type="button" className={ghost} onClick={()=>onPrint(()=>getQuoteRevision(id,rev.revision).then(data=>({item:{draft:false,revision:rev.revision,document:data.item.document}})))}>Yazdır</button>
   </li>)}</ul></div>}
 </section>;
}
// Yeni teklif: müşteri seçilir, taslak açılır.
function NewQuote({onCreated,onCancel,onSessionExpired}) {
 const [customers,setCustomers]=useState(null),[customerId,setCustomerId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 useEffect(()=>{allChoices(listCustomers,{active:'true'}).then(page=>setCustomers(page.items)).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// ilk yükleme
 async function submit(event) {
  event.preventDefault();if(busy||!customerId)return;
  const body={customer_id:customerId};setBusy(true);setError('');
  try {const result=await createQuote(body,keys.current.keyFor(body));keys.current.reset();onCreated(result.item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-teal-200 bg-teal-50/40 p-5">
  <Field label="Müşteri" className="min-w-72 flex-1"><select className="field" value={customerId} required disabled={busy||!customers} onChange={e=>setCustomerId(e.target.value)}>
   <option value="">{customers?'Seçin…':'Müşteriler getiriliyor…'}</option>{customers?.map(c=><option key={c.id} value={c.id}>{c.code} — {c.party.legal_name}</option>)}</select></Field>
  <button className={button} disabled={busy||!customerId}>{busy?'Açılıyor…':'Taslak oluştur'}</button><button type="button" className={ghost} disabled={busy} onClick={onCancel}>Vazgeç</button>
  <p className="w-full text-xs text-slate-500">Numara müşteri kodu ve sıra numarasından oluşur (ör. ABC-001, ABC-002…) ve oluşturulunca verilir.</p>
  {error&&<p role="alert" className="w-full rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 </form>;
}
// Satır bilgisi (formdaki iki sütunlu bloklar).
// Teklif çıktısının renkleri (FRM-04, ADMASOL TEKLİF FORMU 2). Sabit hex: koyu tema çıktıyı etkilemez.
const NAVY='bg-[#16263a] text-white', SOFT='bg-[#cfe3f5]', LABEL='text-[7px] font-bold uppercase tracking-wide text-[#3e5a78]', VALUE='text-[9px] text-[#1e2a36]';
// Lacivert başlık bandı (TEKLİF VEREN, TEKLİF KOŞULLARI...).
function Bar({children}) {
 return <h3 className={`${NAVY} px-3 py-1.5 text-[8.5px] font-bold uppercase tracking-wide`}>{children}</h3>;
}
// Firma kutusundaki etiket / değer satırı.
function Row({label,value,className=''}) {
 return <div className="grid grid-cols-[34%_1fr] items-center gap-2 py-[3px]"><span className={LABEL}>{label}</span><span className={`${VALUE} whitespace-pre-line ${className}`}>{value||''}</span></div>;
}
// Kalem tablosundaki yuvarlak hücre.
const pill='min-h-[13px] rounded-full border border-[#7fb2dd] px-2 py-[1px]';
// FRM-04 düzeninde teklif çıktısı. Tarayıcının yazdır / PDF olarak kaydet'i ile alınır.
function QuoteDocument({result,onClose}) {
 const {document:doc,draft}=result, s=doc.supplier??{}, c=doc.customer, cur=doc.currency;
 const upper=value=>value?String(value).toLocaleUpperCase('tr-TR'):'';
 const join=(...parts)=>parts.filter(Boolean).join('  ·  ');
 const lead=doc.lead_time_value?`${doc.lead_time_value} ${upper(LEAD_UNITS[doc.lead_time_unit])}`:'';
 const notes=[...(doc.customer_rfq_no?[`${doc.customer_rfq_no} nolu teklif isteğine istinaden verilmiştir.`]:[]),...(doc.notes?doc.notes.split('\n').map(l=>l.trim().replace(/^[*•-]\s*/,'')).filter(Boolean):[])];
 const vatLabel=Number(doc.vat_rate).toLocaleString('tr-TR',{maximumFractionDigits:2});
 const form=doc.form??{};
 const formLine=join(form.code,form.published_on&&`Yayın: ${day(form.published_on)}`,form.revision&&`Rev No / Tarihi: ${form.revision} / --`);
 const conditions=[['Termin',lead],['Teslimat yeri',upper(doc.delivery_place)],['Nakliye',upper(FREIGHT[doc.freight_by])],['Ödeme',upper(doc.payment_terms)]];
 const head='border-b-2 border-[#2c9ad6] px-1 py-1.5 text-[7.5px]';
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="relative mx-auto max-w-[210mm] bg-white p-[8mm] font-[Arial,sans-serif] text-[#1e2a36] shadow print:shadow-none">
   {draft&&<div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="-rotate-30 text-[96px] font-black tracking-widest text-red-500/15">TASLAK</span></div>}
   {formLine&&<p className="text-right text-[7px] text-[#3e5a78]">{formLine}</p>}
   <header className="grid grid-cols-[25%_1fr_25%] items-center">
    <img src={logo} alt={s.short_name||'Firma logosu'} className="h-[16mm] w-auto object-contain"/>
    <div className="text-center"><p className="text-[17px] font-bold text-[#16263a]">{upper(s.short_name)}</p><p className="text-[12px] font-bold text-[#2c9ad6]">TEKLİF FORMU</p></div>
   </header>
   <section className="mt-3 grid grid-cols-3 gap-1">
    {[['Teklif no',doc.display_number],['Teklif tarihi',day(doc.quote_date)],['Teklif geçerlilik süresi',doc.validity_days?`${doc.validity_days} GÜN`:'']].map(([label,value])=>
     <div key={label} className={`${SOFT} border-t-[3px] border-[#2c9ad6] px-3 py-1.5`}><p className={LABEL}>{label}</p><p className="mt-1 text-[11px] font-bold text-[#16263a]">{value||''}</p></div>)}
   </section>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    <div className="flex flex-col"><Bar>Teklif veren</Bar><div className={`${SOFT} flex-1 px-3 py-1.5`}>
     <Row label="Firma adı" value={upper(s.legal_name)}/>
     <Row label="Adres" value={upper(s.address)}/>
     <Row label="İlgili kişi" value={upper(s.contact_name)}/>
     <Row label="Mail" value={s.email} className="!text-[#0f5e9c]"/>
     <Row label="Vergi dairesi / no" value={join(upper(s.tax_office),s.tax_id)}/>
     <Row label="Banka" value={s.bank?upper([s.bank.bank_name,s.bank.branch].filter(Boolean).join(' / ')):''}/>
     <Row label="IBAN" value={s.bank?.iban?.replace(/(.{4})/g,'$1 ').trim()}/>
    </div></div>
    <div className="flex flex-col"><Bar>Teklif verilen</Bar><div className={`${SOFT} flex-1 px-3 py-1.5`}>
     <Row label="Firma adı" value={upper(c.legal_name)}/>
     <Row label="Adres" value={upper(c.address)}/>
     <Row label="İlgili kişi" value={upper(c.contact_name)}/>
     <Row label="Mail" value={c.contact_email} className="!text-[#0f5e9c]"/>
     <Row label="Vergi dairesi / no" value={join(upper(c.tax_office),c.tax_id)}/>
    </div></div>
   </section>
   <section className="mt-3 break-inside-avoid">
    <Bar>Teklif koşulları</Bar>
    <div className="mt-1 grid grid-cols-4 gap-1">{conditions.map(([label,value])=>
     <div key={label} className={`${SOFT} border-l-[3px] border-[#2c9ad6] px-3 py-1.5`}><p className={LABEL}>{label}</p><p className="mt-1 text-[9.5px] font-bold text-[#16263a]">{value}</p></div>)}</div>
   </section>
   <table className="mt-3 w-full border-collapse text-[8.5px]">
    <thead><tr className={NAVY}>
     <th className={`${head} w-[6%] text-center`}>#</th>
     <th className={`${head} w-[17%] text-center`}>PARÇA NO</th>
     <th className={`${head} text-left`}>AÇIKLAMA</th>
     <th className={`${head} w-[9%] text-center`}>ADET</th>
     <th className={`${head} w-[15%] text-right`}>BİRİM FİYAT</th>
     <th className={`${head} w-[16%] text-right`}>TOPLAM</th>
    </tr></thead>
    <tbody>{doc.lines.map(line=><tr key={line.line_no} className="break-inside-avoid">
     <td className="p-[2px]"><div className={`${pill} text-center text-[#3e5a78]`}>{line.line_no}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{line.part_no}{line.drawing_revision&&<span className="text-[#3e5a78]"> (Rev. {line.drawing_revision})</span>}</div></td>
     <td className="p-[2px]"><div className={pill}>{line.description}{(line.material_grade||line.material_size)&&<span className="block text-[#3e5a78]">Malzeme: {[line.material_grade,line.material_size].filter(Boolean).join(' · ')}</span>}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{quantity(line.quantity)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-right`}>{money(line.unit_price,cur)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-right font-bold`}>{money(line.line_total,cur)}</div></td>
    </tr>)}</tbody>
   </table>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    <div className={`${SOFT} border-l-[3px] border-[#2c9ad6] px-3 py-2`}>
     <p className="text-[7.5px] font-bold text-[#2c9ad6]">EK BİLGİ</p>
     <ul className="mt-1 space-y-0.5 text-[7.5px] leading-snug">{notes.map((line,i)=><li key={i} className="flex gap-1.5"><span>•</span><span>{line}</span></li>)}</ul>
    </div>
    <div className="self-start">
     <div className={`${SOFT} flex items-center justify-between border-b border-[#a9c9e6] px-3 py-2 text-[#16263a]`}><span className="text-[9px] font-bold">GENEL TOPLAM</span><span className="text-[11px] font-bold">{money(doc.totals.subtotal,cur)}</span></div>
     <div className="flex items-center justify-between bg-[#2c9ad6] px-3 py-2.5 text-white"><span className="text-[9px] font-bold">KDV DAHİL <span className="ml-2 text-[#ddeffa]">(%{vatLabel})</span></span><span className="text-[13px] font-bold">{money(doc.totals.total,cur)}</span></div>
    </div>
   </section>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    {[['Teklif veren firma',upper(s.contact_name)],['Teklifi onaylayan firma','']].map(([title,name])=>
     <div key={title}><Bar>{title}</Bar><div className={`${SOFT} px-3 py-1.5`}>
      <div className="grid grid-cols-[34%_1fr] items-center gap-2 border-b border-[#a9c9e6] py-1"><span className={LABEL}>İsim soyisim</span><span className={VALUE}>{name}</span></div>
      <div className="h-[16mm] py-1"><span className={LABEL}>Kaşe / imza</span></div>
     </div></div>)}
   </section>
   <footer className="mt-3 border-b-[3px] border-[#2c9ad6] bg-[#16263a] px-3 py-1.5 text-center text-[7px] text-[#9fb6cc]">{join(s.short_name,s.address,s.email)}</footer>
  </article>
 </div>;
}
// Teklifler sekmesi: liste ve süzgeçler; seçilen teklif düzenleme ekranında açılır.
export default function QuotesPage({user,onSessionExpired,onOpenOrder,open,setOpen}) {
 const [filters,setFilters,initialOffset,rememberList]=useListState({q:'',status:''}),[page,setPage]=useState(null),[creating,setCreating]=useState(false);
 const [printing,setPrinting]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await listQuotes({...current,offset});if(ticket!==pageTicket.current)return;rememberList({...response,applied:current});setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open)load(page?.applied??filters,page?.offset??initialOffset);},[open]);
 // Çıktı: belge isteği tamamlanınca yazdırma görünümü açılır.
 async function print(fetcher) {
  setError('');
  try {setPrinting((await fetcher()).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 if(printing) return <QuoteDocument result={printing} onClose={()=>setPrinting(null)}/>;
 if(open) return <>{error&&<p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  <QuoteEditor key={open} id={open} user={user} onSessionExpired={onSessionExpired} onPrint={print} onBack={()=>setOpen(null)} onOpenQuote={setOpen}
   onOpenOrder={can(user,P.ordersRead)?onOpenOrder:null}/></>;
 return <section aria-labelledby="quotes-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="quotes-title" className="font-semibold">Teklifler</h2>
   {can(user,P.quotesCreate)&&can(user,P.customersRead)&&!creating&&<button type="button" className={button} onClick={()=>setCreating(true)}>+ Yeni teklif</button>}</div>
  <p className="mt-2 text-sm text-slate-500">Teklif taslak olarak açılır, kalemler girilir ve gönderilir. Gönderilen her sürüm değiştirilemez olarak saklanır; değişiklik "Revize et" ile aynı teklif üzerinde yeni revizyonla yapılır.</p>
  {creating&&<NewQuote onSessionExpired={onSessionExpired} onCancel={()=>setCreating(false)} onCreated={item=>{setCreating(false);setOpen(item.id);}}/>}
  <form onSubmit={event=>{event.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <Field label="Ara (numara, müşteri, talep no)" className="sm:col-span-2"><input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
   <Field label="Durum"><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}><option value="">Tümü</option>
    {['draft','sent','accepted','rejected','cancelled'].map(s=><option key={s} value={s}>{STATUS[s]}</option>)}</select></Field>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan teklif bulunamadı.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Numara</th><th className="py-2 pr-4">Müşteri</th><th className="py-2 pr-4">Tarih</th>
    <th className="py-2 pr-4">Durum</th><th className="py-2 pr-4 text-right">Tutar (KDV hariç)</th><th className="py-2"><span className="sr-only">Aç</span></th></tr></thead>
   <tbody>{page.items.map(item=><tr key={item.id} className="border-b border-stone-100">
    <td className="py-3 pr-4 font-mono">{item.number}{item.revision>0&&<span className="text-slate-500">-R{item.revision}</span>}</td>
    <td className="py-3 pr-4">{item.customer.name}<span className="block text-xs text-slate-500">{item.customer.code}{item.customer_rfq_no&&<> · Talep {item.customer_rfq_no}</>}</span></td>
    <td className="py-3 pr-4">{day(item.quote_date)}</td>
    <td className="py-3 pr-4"><span className={'rounded-full px-2.5 py-1 text-xs font-medium '+STATUS_STYLE[item.display_status]}>{STATUS[item.display_status]}</span></td>
    <td className="py-3 pr-4 text-right">{money(item.subtotal,item.currency)}</td>
    <td className="py-3"><button type="button" onClick={()=>setOpen(item.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">Aç</button></td>
   </tr>)}</tbody>
  </table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Teklifler getiriliyor…</p>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — "Teklifler" ekranı (Adım 08, K-031).
 * Liste (numara/müşteri/talep no araması, durum süzgeci); yeni teklif müşteri seçilerek taslak açılır. Teklif ekranında
 * FRM-04 alanları, kalem tablosu (ekle/sil/sırala) ve maliyet izni olan kullanıcıya kalem başına "Fiyat oluştur"
 * (CNC hazırlık/işleme, malzeme, dış proses, takım, genel gider — tutar veya doğrudan maliyetin yüzdesi —, kâr oranı; önerilen fiyat)
 * vardır. RFQ kalemleri Excel'den yapıştırılarak toplu eklenebilir (sütun sayısına göre eşleme, başlık satırı atlanır). Ekrandaki tutarlar tahmindir; kayıtta
 * sunucu NUMERIC ile hesaplar. Durum eylemleri: gönder (sürüm dondurulur), revize et, kabul/ret (müşteri kararı), iptal.
 * Adım 09: kabul edilmiş teklif "Siparişe dönüştür" ile taslak siparişe döner (PO + kalem seçimi; sipariş ekranı açılır);
 * "Teklifi kopyala" aynı müşteriye yeni taslak açar; kalem başına sipariş edilen adet ve bağlı siparişler görünür.
 * Çıktı FRM-04 düzenindedir (sol üstte firma logosu, src/assets/admasol-logo.png) ve tarayıcının "Yazdır / PDF olarak kaydet"i ile alınır; taslakta "TASLAK" filigranı vardır.
 * Para girdileri virgül veya nokta ile yazılabilir ve API'ye string ondalık olarak gider. Asıl yetki backend'dedir.
 */
