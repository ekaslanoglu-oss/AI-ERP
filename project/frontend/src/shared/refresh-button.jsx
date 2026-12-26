import { useEffect, useRef, useState } from 'react';
import { watchReads } from '../lib/read-watch.js';
// Bütün 'Yenile' butonları: çalışırken 'Yenileniyor…', sonunda '✓ Yenilendi · saat' ya da 'Yenilenemedi'.
// Sonuç ekranın kendi yükleyicisinden değil istek katmanından okunur (watchReads): ekranlar hatayı kendi içinde yakalar, ayrıntısını kendisi gösterir.
// before: durum yazısı butonun solunda (sağa yaslı butonlar yerinden oynamasın).
export function RefreshButton({onRefresh,label='Yenile',disabled=false,before=false,className=''}) {
 const [state,setState]=useState({});
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
 const click=async()=>{
  setState({busy:true});
  const reads=watchReads();let next;
  try{await onRefresh();const {seen,failed}=await reads.done();next=failed?{error:'Yenilenemedi'}:seen?{ok:new Date().toLocaleTimeString('tr-TR')}:{};}
  catch(e){next={error:'Yenilenemedi: '+e.message};}
  finally{reads.stop();}
  if(mounted.current) setState(next);
 };
 const status=<span role="status" className="text-sm">{state.ok&&<span className="text-emerald-700">✓ Yenilendi · {state.ok}</span>}{state.error&&<span className="text-red-700">{state.error}</span>}</span>;
 return <span className="inline-flex flex-wrap items-center gap-3">{before&&status}
  <button type="button" className={className} disabled={disabled||state.busy} onClick={click}>{state.busy?'Yenileniyor…':label}</button>{!before&&status}</span>;
}
