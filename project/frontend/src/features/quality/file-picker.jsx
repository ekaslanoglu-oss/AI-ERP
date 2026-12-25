// Ortak dosya seçimi (Dokümanlar K-130, Denetimler K-131): düğme bilgisayarın kendi dosya seçme penceresini açar. Yükleme kapalıysa dosyanın yeri yazılır.
import { useRef,useState } from 'react';
import { FILE_ACCEPT,fileProblem,fileSize } from './document-files.js';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
// value: {file,location,...}; onChange aynı biçimde yeni değeri alır.
export function FilePicker({enabled,value,onChange,disabled}) {
 const input=useRef(null),[problem,setProblem]=useState('');
 function pick(file) {if(!file)return;const text=fileProblem(file);setProblem(text??'');onChange({...value,file:text?null:file});}
 return <div className="grid gap-3 sm:col-span-4 sm:grid-cols-4">
  {enabled?<div className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Dosya</span>
   <input ref={input} type="file" accept={FILE_ACCEPT} className="hidden" onChange={e=>{pick(e.target.files?.[0]);e.target.value='';}}/>
   <button type="button" className={ghost} disabled={disabled} onClick={()=>input.current?.click()}>{value.file?'Başka dosya seç':'Dosya ekle'}</button>
   {value.file&&<span className="ml-3 break-all">{value.file.name} ({fileSize(value.file.size)}) <button type="button" className="text-red-700 underline" disabled={disabled} onClick={()=>onChange({...value,file:null})}>Kaldır</button></span>}
   {problem&&<p role="alert" className="mt-1 text-red-800">{problem}</p>}
   <p className="mt-1 text-xs text-slate-500">PDF, Word, Excel, JPG, PNG en çok 25 MB; DWG, STEP en çok 100 MB.</p></div>
  :<p className="text-sm text-slate-500 sm:col-span-4">Dosya yükleme bu sunucuda henüz açık değil. Şimdilik dosyanın nerede durduğunu yazın.</p>}
  <label className="block text-sm sm:col-span-2"><span className="mb-1 block font-medium">{enabled?'Dosyanın yeri (dosya eklenmiyorsa)':'Dosyanın yeri'}</span><input className="field" maxLength={300} required={!value.file} disabled={disabled} value={value.location} onChange={e=>onChange({...value,location:e.target.value})}/></label>
 </div>;
}
