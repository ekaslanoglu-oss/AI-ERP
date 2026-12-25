import { useCallback,useEffect,useRef,useState } from 'react';
import { api } from '../../lib/api.js';
import { Icon } from '../../shell/icons.jsx';
import { badgeText,markLocally,VIEWS } from './index.js';
// Yenileme aralığı ve iki istek arasındaki en kısa süre.
const EVERY=2*60*1000, MIN_GAP=15*1000;
const DOT={danger:'bg-red-500',warning:'bg-amber-500',info:'bg-sky-500'};
const DOT_LABEL={danger:'Acil',warning:'Uyarı',info:'Bilgi'};
const URL='/notifications/notifications';
// Üst çubuktaki zil: okunmamış sayısı, açılır liste, tıklayınca ilgili ekran.
export function NotificationBell({canOpen,onOpen,visit,onSessionExpired}) {
 const [data,setData]=useState(null), [open,setOpen]=useState(false), [error,setError]=useState(''), [onlyUnread,setOnlyUnread]=useState(false);
 const box=useRef(null), button=useRef(null), last=useRef(0), turn=useRef(0);
 // quiet: arka plan yenilemesi; hatası gösterilmez ve oturum düşmüşse yazılmakta olan formdan atmaz.
 const load=useCallback(async(quiet=true)=>{
  if(quiet&&Date.now()-last.current<MIN_GAP) return;
  last.current=Date.now();const mine=++turn.current;
  try{const next=await api(URL);if(mine===turn.current){setData(next);setError('');}}
  catch(e){if(quiet||mine!==turn.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
 },[]);
 // Ekran değiştikçe yenilenir.
 useEffect(()=>{load();},[visit,load]);
 // Kullanıcı bilgisayar başındaysa iki dakikada bir yenilenir. Kimse yokken istek atılmaz: yoksa 30 dakikalık oturum süresi hiç dolmaz.
 useEffect(()=>{
  let active=false;const seen=()=>{active=true;};
  const events=['pointerdown','pointermove','keydown'];
  for(const name of events) window.addEventListener(name,seen,{passive:true});
  const timer=setInterval(()=>{if(active&&!document.hidden){active=false;load();}},EVERY);
  return ()=>{clearInterval(timer);for(const name of events) window.removeEventListener(name,seen);};
 },[load]);
 // Dışarı tıklama ve Esc listeyi kapatır.
 useEffect(()=>{
  if(!open) return;
  const outside=e=>{if(!box.current?.contains(e.target))setOpen(false);};
  const key=e=>{if(e.key==='Escape'){setOpen(false);button.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
 },[open]);
 async function markRead(keys) {
  if(!keys.length) return;
  // Süren yenilemenin eski sonucu işareti geri almasın.
  turn.current++;setData(now=>markLocally(now,keys));setError('');
  try{await api(URL+'/actions/mark-read',{method:'POST',body:{keys},idempotencyKey:crypto.randomUUID()});}
  catch(e){if(e.status===401)onSessionExpired();else{await load(false);setError(e.message);}}
 }
 const choose=item=>{if(!item.read) markRead([item.key]);if(canOpen(VIEWS[item.type])){setOpen(false);onOpen(VIEWS[item.type],item.record_id??null);}};
 const unread=data?.unread??0, items=(data?.items??[]).filter(item=>!onlyUnread||!item.read);
 return <div ref={box} className="relative">
  <button ref={button} type="button" aria-expanded={open} aria-haspopup="dialog" title="Bildirimler" aria-label={unread?`Bildirimler, ${unread} okunmamış`:'Bildirimler'}
   onClick={()=>{setOpen(!open);if(!open) load(false);}} className="glass-control grid h-11 w-11 place-items-center rounded-xl hover:text-[var(--text)]">
   <Icon name="bell" size={20}/>
   {unread>0&&<span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none text-white">{badgeText(unread)}</span>}
  </button>
  {open&&<section role="dialog" aria-label="Bildirimler"
   className="fixed inset-x-3 top-20 z-30 flex max-h-[75dvh] flex-col overflow-hidden rounded-2xl border border-[var(--line-2)] bg-[var(--surface-solid)] text-[var(--text)] shadow-[var(--shadow)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-13 sm:w-[26rem]">
   <header className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
    <h2 className="font-semibold">Bildirimler</h2>
    <button type="button" disabled={!unread} onClick={()=>markRead(data.items.filter(item=>!item.read).map(item=>item.key))} className="text-sm text-[var(--link)] hover:underline disabled:opacity-40 disabled:no-underline">Hepsini okundu yap</button>
   </header>
   <label className="flex items-center gap-2 border-b border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={onlyUnread} onChange={e=>setOnlyUnread(e.target.checked)}/>Yalnız okunmamışlar</label>
   {error&&<p role="alert" className="border-b border-[var(--line)] px-4 py-2 text-sm text-red-700">{error}</p>}
   {data?.failed.length>0&&<p role="alert" className="border-b border-[var(--line)] px-4 py-2 text-sm text-amber-800">Şu an alınamadı: {data.failed.join(', ')}</p>}
   <ul className="flex-1 overflow-y-auto">
    {items.map(item=><li key={item.key} className="border-b border-[var(--line)] last:border-0">
     <button type="button" onClick={()=>choose(item)} className={'flex w-full gap-3 px-4 py-3 text-left hover:bg-[var(--accent)]/10 '+(item.read?'opacity-60':'')}>
      <span className={'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full '+DOT[item.severity]}><span className="sr-only">{DOT_LABEL[item.severity]}</span></span>
      <span className="min-w-0"><span className={'block text-sm '+(item.read?'':'font-semibold')}>{item.title}{!item.read&&<span className="sr-only"> (okunmadı)</span>}</span>
       <span className="block break-words text-[13px] text-[var(--muted)]">{item.text}</span></span>
     </button></li>)}
    {!items.length&&<li className="px-4 py-8 text-center text-sm text-[var(--muted)]">{!data?(error?'Bildirimler alınamadı.':'Yükleniyor…'):onlyUnread&&data.items.length?'Okunmamış bildirim yok.':'Şu an bildirim yok.'}</li>}
   </ul>
   {data?.truncated&&<p className="border-t border-[var(--line)] px-4 py-2 text-xs text-[var(--muted)]">Yalnız en acil olanlar gösteriliyor; tamamı ilgili ekranlarda.</p>}
  </section>}
 </div>;
}
