// React kancaları.
import { useState } from 'react';
// Küçük kutu sınıfı (sipariş ve teklif ekranlarıyla aynı).
const small='field !px-2 !py-2';
// Malzeme ölçüsü kalıbı: çubuk "Ø20 x 100 mm", levha "10 x 200 x 300"; uymayan eski değerler serbest metin kalır.
// Kayıt tek metin alanında (material_size) tutulur; biçim metinden okunur.
const SIZE_SHAPES={bar:'Çubuk',plate:'Levha',free:'Serbest'};
const BAR_SIZE=/^Ø\s*([^x]*?)\s*x\s*([^x]*?)\s*mm$/i;
const PLATE_SIZE=/^([^xØ]*?)\s*x\s*([^x]*?)\s*x\s*([^x]*?)$/i;
export function parseSize(value) {
 const v=(value??'').trim();
 let m=v.match(BAR_SIZE);if(m)return{shape:'bar',parts:[m[1],m[2]]};
 m=v.match(PLATE_SIZE);if(m)return{shape:'plate',parts:[m[1],m[2],m[3]]};
 return{shape:v?'free':'bar',parts:[]};
}
// Parçalar boşsa ölçü boş kaydedilir.
export function composeSize(shape,parts) {
 if(!parts.some(p=>p.trim()))return'';
 return shape==='bar'?`Ø${parts[0].trim()} x ${parts[1].trim()} mm`:parts.map(p=>p.trim()).join(' x ');
}
// Çubuk/levha seçimli ölçü girişi; kutulara yalnız sayı yazılır ("x" ve "Ø" ayraçları otomatik).
export default function MaterialSize({value,onChange,disabled,compact=false}) {
 const [shape,setShape]=useState(()=>parseSize(value).shape);
 const parsed=parseSize(value);
 const count=shape==='bar'?2:3;
 const parts=parsed.shape===shape?parsed.parts:Array(count).fill('');
 const clean=v=>v.replace(/[xX×Ø*]/g,'');
 const setPart=(i,v)=>{const next=[...parts];next[i]=clean(v);onChange(composeSize(shape,next));};
 // Biçim değişince eski ölçü yeni kalıba uymuyorsa temizlenir; serbest metne geçişte metin korunur.
 const changeShape=next=>{setShape(next);if(next!=='free'&&parseSize(value).shape!==next)onChange('');};
 const box=small+(compact?' !w-14 text-center':' !w-20 text-center');
 const sep=t=><span className="text-sm text-slate-500">{t}</span>;
 return <div className="space-y-1">
  <select className={small+(compact?' !w-36':'')} value={shape} disabled={disabled} aria-label="Malzeme biçimi" onChange={e=>changeShape(e.target.value)}>
   {Object.entries(SIZE_SHAPES).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
  {shape==='free'?<input className={small+(compact?' !w-36':'')} value={value} maxLength={100} placeholder="Ölçüsü" disabled={disabled} onChange={e=>onChange(e.target.value)}/>
   :<div className="flex items-center gap-1">
    {shape==='bar'&&sep('Ø')}
    <input className={box} inputMode="decimal" value={parts[0]} maxLength={20} aria-label={shape==='bar'?'Çap':'Kalınlık'} placeholder={shape==='bar'?'çap':'kalınlık'} disabled={disabled} onChange={e=>setPart(0,e.target.value)}/>
    {sep('x')}
    <input className={box} inputMode="decimal" value={parts[1]} maxLength={20} aria-label={shape==='bar'?'Boy':'En'} placeholder={shape==='bar'?'boy':'en'} disabled={disabled} onChange={e=>setPart(1,e.target.value)}/>
    {shape==='bar'?sep('mm'):<>{sep('x')}<input className={box} inputMode="decimal" value={parts[2]} maxLength={20} aria-label="Boy" placeholder="boy" disabled={disabled} onChange={e=>setPart(2,e.target.value)}/></>}
   </div>}
 </div>;
}

// Ölçüden ağırlık (kg): çubuk π·(çap/2)²·boy, levha kalınlık·en·boy (mm³) × yoğunluk (g/cm³) / 10⁶. Ölçü eksikse null.
export function sizeWeight(value,density) {
 const {shape,parts}=parseSize(value), n=parts.map(p=>Number(String(p).replace(',','.'))), d=Number(String(density??'').replace(',','.'));
 if(!['bar','plate'].includes(shape) || !n.length || n.some(x=>!Number.isFinite(x)||x<=0) || !(d>0)) return null;
 const volume=shape==='bar'?Math.PI*(n[0]/2)**2*n[1]:n[0]*n[1]*n[2];
 return volume*d/1e6;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: ortak bileşen (shared). Malzeme ölçüsü Çubuk (Ø_ x _ mm) / Levha (_ x _ x _) / Serbest seçilerek girilir;
 * değer tek metin olarak saklanır ve biçim metinden okunur. Sipariş kaleminde (malzeme ölçüsü) ve teklifin malzeme maliyet satırında
 * (K-098: ölçü + yoğunluk → kg) ve depoda hammadde stok kartının boyutunda kullanılır.
 */
