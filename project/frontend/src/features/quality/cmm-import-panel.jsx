// React kancaları.
import { useState } from 'react';
// Rapor okuma ve balon eşleme (DOM'suz).
import { parseDelimited,applyMapping } from './cmm-import.js';
const ghost='rounded-xl border border-stone-300 bg-white px-4 py-3 text-base hover:bg-stone-50 disabled:opacity-50';
const MAX_BYTES=2*1024*1024;

// Tablet: CMM raporundan ölçü doldurma (K-120). Dosya (CSV / TXT) tarayıcıda okunur ya da tablo yapıştırılır; sunucuya gitmez.
// mappings: etkin şablonlar; characteristics: adımın ölçüleri; onApply(values): {karakteristik id → değer} (bir parça).
export default function CmmImportPanel({mappings,characteristics,onApply,label='CMM raporundan doldur'}) {
 const [open,setOpen]=useState(false),[mappingId,setMappingId]=useState(mappings[0]?.id??''),[text,setText]=useState(''),[result,setResult]=useState(null),[error,setError]=useState('');
 if(!mappings.length||!characteristics.some(ch=>ch.kind!=='attribute')) return null;
 if(!open) return <button type="button" className={ghost} onClick={()=>setOpen(true)}>{label}</button>;
 const mapping=mappings.find(m=>m.id===mappingId);
 function read(source) {
  setError('');setResult(null);
  if(!mapping) return setError('Şablon seçin.');
  const outcome=applyMapping(parseDelimited(source,mapping.delimiter),mapping,characteristics);
  if(outcome.error) return setError(outcome.error);
  if(!outcome.matched) return setError('Rapordan hiçbir balon eşleşmedi. Şablonu ve raporu kontrol edin.');
  setResult(outcome);
 }
 async function pick(file) {
  if(!file) return;
  if(file.size>MAX_BYTES) return setError('Dosya 2 MB\'tan büyük olamaz.');
  try {const content=await file.text();setText(content);read(content);} catch {setError('Dosya okunamadı.');}
 }
 const list=(title,items)=>items.length?<li>{title}: {items.join(', ')}</li>:null;
 return <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3">
  <p className="text-sm font-medium">CMM raporundan doldur (rapor sisteme kaydedilmez; bir rapor bir parça)</p>
  <div className="flex flex-wrap items-end gap-2">
   <label className="text-sm"><span className="mb-1 block">Şablon</span><select className="field !py-3 text-base" value={mappingId} onChange={e=>{setMappingId(e.target.value);setResult(null);}}>
    {mappings.map(m=><option key={m.id} value={m.id}>{m.name}{m.software?` (${m.software})`:''}</option>)}</select></label>
   <label className="text-sm"><span className="mb-1 block">Dosya (CSV / TXT)</span>
    <input type="file" accept=".csv,.txt,text/csv,text/plain" className="block text-sm" onChange={e=>{pick(e.target.files?.[0]);e.target.value='';}}/></label>
  </div>
  <label className="block text-sm"><span className="mb-1 block">ya da Excel'den kopyalayıp yapıştırın</span>
   <textarea className="field text-sm" rows={3} value={text} onChange={e=>{setText(e.target.value);setResult(null);}} onPaste={e=>{const pasted=e.clipboardData.getData('text');if(pasted){e.preventDefault();setText(pasted);read(pasted);}}}/></label>
  <div className="flex flex-wrap gap-2"><button type="button" className={ghost} disabled={!text.trim()} onClick={()=>read(text)}>Oku</button>
   <button type="button" className={ghost} onClick={()=>{setOpen(false);setText('');setResult(null);setError('');}}>Kapat</button></div>
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
  {result&&<div className="rounded-lg bg-white p-2 text-sm">
   <p className="font-medium text-teal-800">{result.matched} ölçü eşleşti.</p>
   <ul className="mt-1 list-disc pl-5 text-slate-700">
    {list('Raporda olmayan balonlar (elle girin)',result.missing)}
    {list('Bu adımda olmayan balonlar (atlandı)',result.unmatched)}
    {list('Nitel ölçüler (elle seçin)',result.attributes)}
    {list('Rapor satırında iki kez geçen (ilki alındı)',result.duplicates)}
    {result.invalid.length>0&&<li>Sayı olmayan değerler: {result.invalid.map(x=>`${x.balloon} "${x.value}"`).join(', ')}</li>}
   </ul>
   <button type="button" className="mt-2 rounded-xl bg-teal-800 px-5 py-3 text-base font-semibold text-white" onClick={()=>{onApply(result.values);setOpen(false);setText('');setResult(null);}}>Değerleri forma yaz</button>
  </div>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality — tablet için CMM rapor okuma paneli (K-120). Atölye ekranının ilk parça ölçümü ve adet kaydı formlarında kullanılır.
 * Okunan değerler forma yazılır; kullanıcı kontrol edip olağan "Kaydet" ile gönderir (sunucu ölçümü yine doğrular).
 */
