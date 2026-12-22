import {useEffect,useState,useRef} from 'react';
import {managedHealth,managedHealthSupported} from '../../lib/api.js';
import {clearUnsavedDrafts} from '../../shared/unsaved-drafts.js';
import {getManagedIntent,clearManagedIntent,managedEvent} from './managed-client.js';
import {maintenanceView} from './managed-view.js';

// Independent of authentication/BackupPage. Maintenance remains visible after
// API shutdown, session revocation, navigation, or browser refresh.
export default function ManagedGate({children}){
 const supported=managedHealthSupported();
 const [intent,setIntent]=useState(()=>getManagedIntent()),[status,setStatus]=useState(null),[checked,setChecked]=useState(!supported),[revision,setRevision]=useState(0);
 const active=useRef(false),seen=useRef(false);
 useEffect(()=>{
  if(!supported)return;
  let alive=true,pending=false;
  async function poll(){
   if(pending||!alive)return;pending=true;
   const current=getManagedIntent();
   if(alive)setIntent(current);
   try{const s=await managedHealth(current?.id);if(alive){seen.current=seen.current||s?.managed===true;setStatus(s);}}
   catch{if(alive)setStatus(null);}
   finally{pending=false;if(alive)setChecked(true);}
  }
  const timer=setInterval(poll,2500);window.addEventListener(managedEvent,poll);poll();
  return()=>{alive=false;clearInterval(timer);window.removeEventListener(managedEvent,poll);};
 },[supported]);
 const view=maintenanceView(status,intent);
 // Once managed maintenance has been observed, a brief lost connection is not
 // evidence that the ERP is ready. Unmount protected content during downtime.
 const wait=(!status&&seen.current&&!intent)?{show:true,title:'ERP bağlantısı bekleniyor',detail:'Hizmetin yeniden açılması doğrulanıyor.',canReturn:false}:view;
 const show=supported&&(!checked||wait.show);
 useEffect(()=>{if(show&&!active.current){active.current=true;clearUnsavedDrafts();}else if(!show&&active.current){active.current=false;}},[show]);
 function returned(){clearManagedIntent();setIntent(null);setRevision(x=>x+1);}
 if(!show)return <div key={revision} className="contents">{children}</div>;
 const data=checked?wait:{title:'ERP hizmet durumu kontrol ediliyor',detail:'Bağlantı doğrulanıyor.',canReturn:false};
 return <main className="min-h-dvh bg-slate-950 text-slate-100 grid place-items-center p-5">
  <section className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-7 space-y-5" aria-label="ERP bakım durumu">
   <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-400 font-bold text-slate-950" aria-hidden="true">A</span><span className="font-semibold">ADMASOL ERP</span></div>
   <div role="status" aria-live="polite" className="space-y-3">
    <h1 className="text-2xl font-semibold">{data.title}</h1>
    <p className="text-sm leading-relaxed text-slate-300">{data.detail}</p>
    {!data.canReturn&&status?.phase!=='needs_operator'&&<div className="h-1 overflow-hidden rounded bg-slate-700" aria-hidden="true"><div className="h-full w-1/3 animate-pulse rounded bg-teal-400"/></div>}
   </div>
   {data.canReturn&&<button type="button" onClick={returned} className="rounded-lg bg-teal-400 px-5 py-3 font-semibold text-slate-950 hover:bg-teal-300 focus-visible:outline-2">ERP'ye dön</button>}
  </section>
 </main>;
}
