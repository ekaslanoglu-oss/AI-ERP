import { useEffect,useRef,useState } from 'react';
import { api } from '../../lib/api.js';
import { findScreens,flatResults,RECORDS } from './index.js';
// Üst çubuktaki arama: kayıtları (iş emri, parça, müşteri…) ve ekranları bulur. Ctrl+K ile odaklanır, ok tuşları ve Enter ile açılır.
export function GlobalSearch({screens,canOpen,onOpen,onSessionExpired}) {
 const [text,setText]=useState(''), [open,setOpen]=useState(false), [active,setActive]=useState(0), [result,setResult]=useState(null), [error,setError]=useState('');
 const input=useRef(null), list=useRef(null);
 const q=text.trim(), ready=result?.q===q, waiting=q.length>1&&!ready&&!error;
 // Yazma durunca aranır; eski aramanın geç gelen sonucu yenisinin yerine geçmez.
 useEffect(()=>{
  setError('');
  if(q.length<2) return;
  let current=true;
  const timer=setTimeout(()=>{api('/search/search?q='+encodeURIComponent(q)).then(data=>{if(current){setResult({q,...data});setActive(0);}})
   .catch(e=>{if(!current)return;if(e.status===401)onSessionExpired();else setError(e.message);});},250);
  return ()=>{current=false;clearTimeout(timer);};
 },[q]);
 useEffect(()=>{const onKey=event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();input.current?.focus();input.current?.select();}};
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[]);
 const rows=flatResults(ready?result.groups:[],findScreens(screens,q),canOpen), shown=open&&q.length>0;
 useEffect(()=>{if(shown)list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});},[active,shown]);
 const choose=row=>{onOpen(row.view,row.record??null);setText('');setResult(null);setOpen(false);input.current?.blur();};
 const onKeyDown=event=>{
  if(event.key==='ArrowDown'){event.preventDefault();setActive(i=>Math.min(i+1,rows.length-1));}
  else if(event.key==='ArrowUp'){event.preventDefault();setActive(i=>Math.max(i-1,0));}
  // Sonuç gelmeden Enter'a basılırsa yanlış ekran açılmasın.
  else if(event.key==='Enter'){event.preventDefault();if(!waiting&&rows[active])choose(rows[active]);}
  else if(event.key==='Escape'){setText('');setOpen(false);event.currentTarget.blur();}
 };
 return <div className="relative order-last w-full md:order-none md:w-auto md:min-w-[12rem] md:flex-[0_1_21rem]">
  <label className="glass-control flex h-11 items-center gap-2.5 rounded-xl px-3.5 text-[var(--muted-2)]">
   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
   <span className="sr-only">Kayıt veya ekran ara</span>
   <input ref={input} id="global-search" type="search" role="combobox" aria-expanded={shown} aria-controls="global-search-list" aria-activedescendant={shown&&rows[active]?'search-'+active:undefined} autoComplete="off" maxLength={100}
    value={text} placeholder="İş emri, parça, müşteri ara…" onChange={e=>{setText(e.target.value);setActive(0);setOpen(true);}}
    onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)} onKeyDown={onKeyDown}
    className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted-2)]"/>
   <kbd className="hidden rounded-md border border-[var(--line-2)] px-1.5 py-0.5 text-[11px] lg:inline">Ctrl K</kbd>
  </label>
  {shown&&<div className="absolute inset-x-0 top-12 z-30 max-h-[70dvh] overflow-y-auto rounded-xl border border-[var(--line-2)] bg-[var(--surface-solid)] py-1 shadow-[var(--shadow)] md:left-auto md:w-[28rem]">
   <ul ref={list} id="global-search-list" role="listbox" aria-label="Arama sonuçları">{rows.map((row,i)=><li key={row.key} id={'search-'+i} role="option" aria-selected={i===active}>
    {row.heading&&<p className="px-3.5 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">{row.heading}</p>}
    <button type="button" tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(row)} onMouseEnter={()=>setActive(i)}
     className={'block w-full px-3.5 py-2 text-left text-sm '+(i===active?'bg-[var(--accent)]/15 text-[var(--text)]':'text-[var(--text-2)]')}>
     {row.record?<><span className="font-semibold">{row.record.title}</span>{row.record.text&&<span className="block truncate text-[13px] text-[var(--muted)]">{row.record.text}</span>}</>
      :<span className="flex justify-between gap-3"><span>{row.label}</span><span className="text-[11px] text-[var(--muted)]">{row.group}</span></span>}</button>
    {row.more&&<p className="px-3.5 pb-1 text-xs text-[var(--muted)]">Daha fazlası var; aramayı daraltın.</p>}</li>)}</ul>
   {error?<p role="alert" className="px-3.5 py-2 text-sm text-red-700">{error}</p>
    :waiting?<p role="status" className="px-3.5 py-2 text-sm text-[var(--muted)]">Aranıyor…</p>
    :q.length<2?!rows.length&&<p className="px-3.5 py-2 text-sm text-[var(--muted)]">En az 2 harf yazın.</p>
    :!rows.length&&<p role="status" className="px-3.5 py-2 text-sm text-[var(--muted)]">Sonuç bulunamadı.</p>}
   {ready&&result.failed.length>0&&<p role="alert" className="px-3.5 py-2 text-sm text-amber-800">Şu an aranamadı: {result.failed.map(type=>RECORDS[type]?.[0]??type).join(', ')}</p>}
  </div>}
 </div>;
}
