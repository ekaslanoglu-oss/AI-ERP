// Caps Lock göstergesi (giriş ve parola değiştirme). Tarayıcı durumu ancak bir tuşa veya fareye basılınca bildirir; o ana kadar yazı boş, yeri ayrılmıştır.
import { useEffect,useState } from 'react';
export default function CapsLock({tone='text-orange-400'}) {
 const [on,setOn]=useState(null);
 useEffect(()=>{
  // Otomatik doldurma getModifierState'i olmayan olay üretebilir.
  const read=e=>{if(typeof e.getModifierState==='function') setOn(e.getModifierState('CapsLock'));};
  const events=['keydown','keyup','mousedown'];
  events.forEach(name=>window.addEventListener(name,read));
  return ()=>events.forEach(name=>window.removeEventListener(name,read));
 },[]);
 return <p role="status" className={'min-h-5 text-center text-xs font-semibold leading-5 '+tone}>{on===null?'':on?'⚠ Caps Lock Açık':'⚠ Caps Lock Kapalı'}</p>;
}
