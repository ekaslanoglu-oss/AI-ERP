// React kancaları.
import { useEffect, useMemo, useRef, useState } from 'react';
// PDF açma, özet, balonlu PDF ve indirme (tarayıcıda; sunucuya gitmez).
import { openPdf,sha256Hex,pdfErrorMessage,buildBalloonedPdf,downloadBytes,BALLOON_RADIUS } from '../balloon-pdf.js';
// Ölçü adayları, okuma sırası, balon yeri.
import { detectDimensions,readingOrder,balloonSpot,anchorOf } from '../balloon-detect.js';
// Taranmış sayfadan okuma (tarayıcıda; motor yalnız gerekince yüklenir).
import { needsOcr,hasHiddenText,readPage,closeOcr } from '../balloon-ocr.js';
const button='rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='field !px-1.5 !py-1 text-xs';
const MAX_BYTES=100*1024*1024;
const clamp=v=>Math.min(1,Math.max(0,v));
const balloonKey=value=>String(value??'').trim().toLocaleLowerCase('tr-TR');
// Sıradaki balon no: listedeki en büyük sayısal numaranın bir fazlası.
const nextNumber=rows=>String(Math.max(0,...rows.map(r=>/^\d+$/.test(r.balloon_no.trim())?Number(r.balloon_no):0))+1);
// Okuma sırası anahtarı (çizgi ucuna göre): sayfa, %6'lık yatay bant, soldan sağa.
const orderKey=r=>r.position?[r.position.page,Math.floor(r.position.anchor_y/0.06),r.position.anchor_x]:[Infinity,0,0];
const compare=(a,b)=>{const x=orderKey(a),y=orderKey(b);return (x[0]-y[0])||(x[1]-y[1])||(x[2]-y[2]);};

// PDF balonlama çalışma alanı (K-091). rows: düzenleyicideki balon satırları (form biçimi, konumlu olabilir); drawing: kayıtlı PDF bilgisi (ad, özet, sayfa).
// makeRow: ölçü değeri → form satırı. onApply(rows, drawing): listeye aktarır. Resim yalnız bu sayfanın belleğinde durur.
export default function BalloonPdfPage({rows:initialRows,drawing,title,canEdit,makeRow,onApply,onClose}) {
 const [file,setFile]=useState(null),[views,setViews]=useState([]),[pageNo,setPageNo]=useState(1),[zoom,setZoom]=useState(1),[width,setWidth]=useState(900);
 const [rows,setRows]=useState(initialRows),[selected,setSelected]=useState(null),[placing,setPlacing]=useState(null),[adding,setAdding]=useState(false);
 const [warnings,setWarnings]=useState({}),[unchecked,setUnchecked]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[dirty,setDirty]=useState(false);
 const docRef=useRef(null),canvasRef=useRef(null),boxRef=useRef(null),dragRef=useRef(null),renderRef=useRef(null);
 const view=views[pageNo-1], scale=view?width*zoom/view.width:1, vw=view?view.width*scale:0, vh=view?view.height*scale:0;
 const mismatch=file&&drawing&&drawing.sha256!==file.sha256;
 const change=next=>{setRows(next);setDirty(true);setNotice('');};
 const patch=(key,value)=>change(rows.map(r=>r.key===key?{...r,...value}:r));
 // Kapsayıcı genişliği (sayfa genişliğe sığdırılır).
 useEffect(()=>{const el=boxRef.current;if(!el)return;const ro=new ResizeObserver(()=>setWidth(Math.max(320,el.clientWidth-2)));ro.observe(el);return()=>ro.disconnect();},[file]);
 // Sayfa çizimi (önceki çizim iptal edilir; ekran yoğunluğuna göre net).
 useEffect(()=>{
  const doc=docRef.current, canvas=canvasRef.current;
  if(!doc||!canvas||!view) return;
  let cancelled=false;
  (async()=>{
   try {
    renderRef.current?.cancel();
    const page=await doc.getPage(pageNo), viewport=page.getViewport({scale}), dpr=window.devicePixelRatio||1;
    if(cancelled) return;
    canvas.width=Math.floor(viewport.width*dpr);canvas.height=Math.floor(viewport.height*dpr);canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
    const task=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport,transform:dpr!==1?[dpr,0,0,dpr,0,0]:undefined});
    renderRef.current=task;await task.promise;
   } catch(e) {if(e?.name!=='RenderingCancelledException'&&!cancelled) setError('Sayfa çizilemedi: '+(e?.message??''));}
  })();
  return()=>{cancelled=true;};
 },[file,pageNo,scale,view]);
 // Sil tuşu: seçili balon (yazı alanında değilken).
 useEffect(()=>{
  const onKey=e=>{if(e.key!=='Delete'||!selected||!canEdit||/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName??''))return;change(rows.filter(r=>r.key!==selected));setSelected(null);};
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
 },[selected,rows,canEdit]);
 // Kapanırken pdf.js belgesi bırakılır (bellek).
 useEffect(()=>()=>{docRef.current?.destroy?.();closeOcr();},[]);

 async function choose(event) {
  const picked=event.target.files?.[0];event.target.value='';
  if(!picked) return;
  if(picked.size>MAX_BYTES){setError('PDF en çok 100 MB olabilir.');return;}
  setBusy(true);setError('');setNotice('');
  try {
   const bytes=await picked.arrayBuffer(), sha256=await sha256Hex(bytes);
   docRef.current?.destroy?.();
   const doc=await openPdf(bytes);docRef.current=doc;
   const list=[];for(let i=1;i<=doc.numPages;i++) list.push((await doc.getPage(i)).getViewport({scale:1}));
   setViews(list);setPageNo(1);setZoom(1);setFile({name:picked.name.slice(0,255),bytes,sha256,pages:doc.numPages});
   if(drawing&&drawing.sha256!==sha256) setNotice('Bu PDF, listenin balonlandığı dosyadan ('+drawing.name+') farklı. Balonların yeri uymayabilir; gerekirse "Konumları temizle" ile yeniden yerleştirin.');
   // Resimde henüz balon yoksa ölçüler açılır açılmaz bütün sayfalarda otomatik bulunur (elle düzeltme, ekleme, silme sonra yapılır).
   else if(!rows.some(r=>r.position)) {
    if(canEdit) await detect(true,{doc,pages:doc.numPages});
    else setNotice('PDF açıldı ('+doc.numPages+' sayfa). Balon eklemek için "Balon listesi girme" izni gerekir.');
   }
  } catch(e){setError(pdfErrorMessage(e));}
  finally{setBusy(false);}
 }
 // Otomatik bulma: bu sayfa veya bütün sayfalar. Zaten balonu olan ölçü (çizgi ucu yakın) tekrar eklenmez; numara sıradakinden devam eder.
 // opened: PDF açılırken çağrılır (durum henüz güncellenmediği için belge ve sayfa sayısı doğrudan verilir).
 async function detect(all,opened=null) {
  const doc=opened?.doc??docRef.current;if(!doc) return;
  const pageCount=opened?.pages??views.length;
  setBusy(true);setError('');
  try {
   const found=[],failed=[];
   for(const n of all?Array.from({length:pageCount},(_,i)=>i+1):[pageNo]) {
    const page=await doc.getPage(n), vp=page.getViewport({scale:1}), text=await page.getTextContent();
    const written=detectDimensions(text.items,{toView:p=>vp.convertToViewportPoint(p[0],p[1]),width:vp.width,height:vp.height});
    // Yazı yok, yazıdan ölçü çıkmıyor ya da yazı tarayıcının gizli okuması: resimden okunur.
    if(needsOcr(text.items)||!written.length||hasHiddenText(await page.getOperatorList())) {
     setNotice(`Sayfa ${n} / ${pageCount} taranmış; ölçüler resimden okunuyor…`);
     try {for(const c of await readPage(page)) found.push({...c,page:n});}
     catch(e){failed.push(`Sayfa ${n}: ${e?.message??''}`);}
     continue;
    }
    for(const c of written) found.push({...c,page:n});
   }
   const taken=rows.filter(r=>r.position).map(r=>r.position);
   const fresh=readingOrder(found).filter(c=>{const a=anchorOf(c.box);return !taken.some(p=>p.page===c.page&&Math.hypot(p.anchor_x-a.x,p.anchor_y-a.y)<0.02);});
   let number=Number(nextNumber(rows));const added=[],notes={},crops={};
   for(const c of fresh) {
    const a=anchorOf(c.box),s=balloonSpot(c.box,BALLOON_RADIUS),row={...makeRow({...c.value,balloon_no:String(number++)}),position:{page:c.page,x:s.x,y:s.y,anchor_x:a.x,anchor_y:a.y}};
    added.push(row);if(c.warnings.length) notes[row.key]=c.warnings;if(c.crop) crops[row.key]=c.crop;
   }
   change([...rows,...added]);setWarnings(w=>({...w,...notes}));setUnchecked(u=>({...u,...crops}));
   const read=Object.keys(crops).length;
   if(failed.length) setError('Resimden okunamadı. '+failed.join(' '));
   setNotice(added.length?added.length+' ölçü bulundu ve balonlandı'+(Object.keys(notes).length?'; '+Object.keys(notes).length+' tanesinde tolerans eksik (sarı)':'')+(read?`. ${read} tanesi taranmış resimden okundu ve yanlış olabilir: sağdaki listede resimle karşılaştırıp tek tek onaylayın`:'')+'. Her balonu kontrol edin: yanlış olanı seçip silin, kaçanı "Balon ekle" ile ekleyin.'
    :'Yeni ölçü bulunamadı. Balonları "Balon ekle" ile tıklayarak koyun.');
  } catch(e){setError('Ölçüler okunamadı: '+(e?.message??''));}
  finally{setBusy(false);}
 }
 // Resme tıklama: yerleştirilecek satır (konumsuz) veya yeni balon. Tıklanan nokta ölçü yazısı (çizgi ucu), balon sağ üstüne.
 function clickPage(event) {
  if(!view||(!placing&&!adding)||!canEdit) return;
  const rect=event.currentTarget.getBoundingClientRect(), x=clamp((event.clientX-rect.left)/vw), y=clamp((event.clientY-rect.top)/vh);
  const r=BALLOON_RADIUS, position={page:pageNo,x:clamp(x+r*2),y:clamp(y-r*1.6*vw/vh),anchor_x:x,anchor_y:y};
  if(placing){patch(placing,{position});setSelected(placing);setPlacing(null);return;}
  const row={...makeRow({balloon_no:nextNumber(rows),kind:'variable',unit:'mm'}),position};
  change([...rows,row]);setSelected(row.key);
 }
 // Sürükleme: balon (merkez) veya seçili balonun çizgi ucu.
 function startDrag(event,key,part) {
  if(!canEdit) return;
  event.stopPropagation();event.currentTarget.setPointerCapture?.(event.pointerId);dragRef.current={key,part};setSelected(key);
 }
 function moveDrag(event) {
  const drag=dragRef.current;if(!drag) return;
  const rect=event.currentTarget.getBoundingClientRect(), x=clamp((event.clientX-rect.left)/vw), y=clamp((event.clientY-rect.top)/vh);
  setRows(list=>list.map(r=>r.key!==drag.key?r:{...r,position:drag.part==='anchor'?{...r.position,anchor_x:x,anchor_y:y}:{...r.position,x,y}}));setDirty(true);
 }
 function renumber() {
  if(!window.confirm('Balonlar resimdeki sıraya göre (yukarıdan aşağı, soldan sağa) 1\'den başlayarak yeniden numaralanacak. Devam edilsin mi?')) return;
  const sorted=[...rows].sort(compare);change(sorted.map((r,i)=>({...r,balloon_no:String(i+1)})));
 }
 async function download() {
  if(!file) return;
  setBusy(true);setError('');
  try {
   const values=rows.map(r=>({...r,nominal:r.nominal.replace(',','.'),lower_limit:r.lower_limit.replace(',','.'),upper_limit:r.upper_limit.replace(',','.')}));
   const bytes=await buildBalloonedPdf(new Uint8Array(file.bytes),views,values,{title});
   downloadBytes(bytes,file.name.replace(/\.pdf$/i,'')+'-balonlu.pdf');
   setNotice('Balonlu PDF bilgisayarınıza indirildi. Liste ve balon yerleri için "Listeye aktar", ardından düzenleyicide Kaydet.');
  } catch(e){setError(e?.message?.includes('encrypted')?'PDF şifreli olduğu için üzerine yazılamıyor; şifresiz bir kopyasını açın.':'Balonlu PDF oluşturulamadı: '+(e?.message??''));}
  finally{setBusy(false);}
 }
 const apply=()=>{const fileInfo=file?{name:file.name,sha256:file.sha256,pages:file.pages}:drawing;onApply(rows,rows.some(r=>r.position)?fileInfo:null);};
 const close=()=>{if(dirty&&!window.confirm('Listeye aktarılmamış değişiklikler var. Kapatılsın mı?'))return;onClose();};
 // Resimden okunan ve henüz onaylanmamış satırlar: onay bitmeden liste aktarılmaz, PDF indirilmez.
 const pending=rows.filter(r=>unchecked[r.key]);
 const confirm=key=>{setUnchecked(({[key]:_done,...rest})=>rest);const next=pending.find(r=>r.key!==key);if(next){setSelected(next.key);if(next.position&&next.position.page!==pageNo) setPageNo(next.position.page);}};
 const onPage=rows.filter(r=>r.position?.page===pageNo), unplaced=rows.filter(r=>!r.position);
 const duplicates=useMemo(()=>{const c=new Map();for(const r of rows){const k=balloonKey(r.balloon_no);if(k)c.set(k,(c.get(k)??0)+1);}return new Set([...c].filter(([,n])=>n>1).map(([k])=>k));},[rows]);
 const R=BALLOON_RADIUS*vw;
 return <section aria-labelledby="bp-title" className="rounded-2xl border border-stone-200 bg-white p-4">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div><button type="button" className={ghost} onClick={close}>← Balon listesine dön</button>
    <h2 id="bp-title" className="mt-3 font-semibold">PDF'ten balonla — <span className="font-mono">{title}</span></h2>
    <p className="text-xs text-slate-500">PDF yalnız bu ekranda açılır; sunucuya gönderilmez. Sisteme balon listesi, balonların yeri ve dosyanın adı/parmak izi kaydedilir.</p></div>
   <div className="flex flex-wrap gap-2">
    <label className={ghost+' cursor-pointer'}>{file?'Başka PDF aç':'PDF aç'}<input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={busy} onChange={choose}/></label>
    {file&&<button type="button" className={ghost} disabled={busy||pending.length>0} onClick={download}>Balonlu PDF indir</button>}
    {canEdit&&<button type="button" className={button} disabled={busy||!dirty||duplicates.size>0||pending.length>0} onClick={apply}>Listeye aktar</button>}
   </div>
  </div>
  {drawing&&!file&&<p className="mt-3 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">Bu liste <b>{drawing.name}</b> ({drawing.pages} sayfa) üzerinde balonlandı. Balonları görmek için aynı PDF'i açın.</p>}
  {mismatch&&<p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Açılan PDF kayıtlı dosyadan farklı.
   {canEdit&&<button type="button" className="ml-2 underline" onClick={()=>change(rows.map(r=>({...r,position:null})))}>Konumları temizle</button>}</p>}
  {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {pending.length>0&&<p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">{pending.length} ölçü onay bekliyor. Hepsi onaylanmadan listeye aktarılamaz.</p>}
  {duplicates.size>0&&<p role="alert" className="mt-3 text-sm text-red-800">Aynı balon no birden fazla: {[...duplicates].join(', ')}</p>}
  <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
   <div>
    {file&&<div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
     <button type="button" className={ghost+' !px-2'} disabled={pageNo<=1} onClick={()=>setPageNo(pageNo-1)} aria-label="Önceki sayfa">‹</button>
     <span>Sayfa {pageNo} / {file.pages}</span>
     <button type="button" className={ghost+' !px-2'} disabled={pageNo>=file.pages} onClick={()=>setPageNo(pageNo+1)} aria-label="Sonraki sayfa">›</button>
     <button type="button" className={ghost+' !px-2'} onClick={()=>setZoom(z=>Math.max(0.5,z/1.25))} aria-label="Uzaklaştır">−</button>
     <span>%{Math.round(zoom*100)}</span>
     <button type="button" className={ghost+' !px-2'} onClick={()=>setZoom(z=>Math.min(4,z*1.25))} aria-label="Yakınlaştır">+</button>
     {canEdit&&<>
      <button type="button" className={button} disabled={busy} onClick={()=>detect(file.pages>1)}>{busy?'Ölçüler aranıyor…':'Ölçüleri otomatik bul'+(file.pages>1?' (tüm sayfalar)':'')}</button>
      {file.pages>1&&<button type="button" className={ghost} disabled={busy} onClick={()=>detect(false)}>Yalnız bu sayfa</button>}
      <button type="button" className={ghost+(adding?' !border-teal-700 !bg-teal-50':'')} onClick={()=>{setAdding(!adding);setPlacing(null);}}>{adding?'Balon ekleme açık (kapat)':'Balon ekle'}</button>
      <button type="button" className={ghost} disabled={busy||!rows.length} onClick={renumber}>Yeniden numarala</button>
      {selected&&<button type="button" className={ghost} onClick={()=>{change(rows.filter(r=>r.key!==selected));setSelected(null);}}>Seçili balonu sil</button>}
     </>}
    </div>}
    {(adding||placing)&&<p className="mb-2 text-xs text-teal-800">{placing?'Balon '+(rows.find(r=>r.key===placing)?.balloon_no??'')+' için resimde ölçü yazısına tıklayın.':'Resimde ölçü yazısına tıklayın: balon yanına konur. Balonu sürükleyerek taşıyın; seçili balonun çizgi ucunu (kare) da sürükleyebilirsiniz.'}</p>}
    <div ref={boxRef} className="max-h-[78vh] overflow-auto rounded-lg border border-stone-200 bg-stone-100">
     {!file&&<p className="p-10 text-center text-sm text-slate-500">Teknik resmin PDF'ini açın: ölçüler otomatik bulunup balonlanır.
      Sonra yanlış balonu seçip silin, kaçanı "Balon ekle" ile resme tıklayarak ekleyin, balonu sürükleyerek taşıyın. Taranmış PDF'te ölçüler resimden okunur; her birini resimle karşılaştırıp onaylarsınız.</p>}
     {file&&<div className="relative" style={{width:vw,height:vh}}>
      <canvas ref={canvasRef} className="block bg-white"/>
      <svg width={vw} height={vh} className={'absolute inset-0 '+(adding||placing?'cursor-crosshair':'')} onClick={clickPage} onPointerMove={moveDrag} onPointerUp={()=>{dragRef.current=null;}}>
       {onPage.map(r=>{const p=r.position,cx=p.x*vw,cy=p.y*vh,ax=p.anchor_x*vw,ay=p.anchor_y*vh,sel=r.key===selected,warn=warnings[r.key]||unchecked[r.key]||duplicates.has(balloonKey(r.balloon_no));
        const color=sel?'#0f766e':warn?'#b45309':'#b91c1c', d=Math.hypot(ax-cx,ay-cy);
        return <g key={r.key}>
         {d>R*1.2&&<line x1={cx+(ax-cx)/d*R} y1={cy+(ay-cy)/d*R} x2={ax} y2={ay} stroke={color} strokeWidth={Math.max(1,R*0.09)}/>}
         <circle cx={cx} cy={cy} r={R} fill="white" stroke={color} strokeWidth={Math.max(1.2,R*0.14)} className={canEdit?'cursor-move':''}
          onPointerDown={e=>startDrag(e,r.key,'balloon')} onClick={e=>{e.stopPropagation();setSelected(r.key);}}/>
         <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(R*1.05,(R*1.7)/Math.max(1,r.balloon_no.length*0.6))} fontWeight="700" fill={color}
          className="pointer-events-none select-none">{r.balloon_no}</text>
         {sel&&canEdit&&<rect x={ax-4} y={ay-4} width={8} height={8} fill={color} className="cursor-move" onPointerDown={e=>startDrag(e,r.key,'anchor')}/>}
        </g>;})}
      </svg>
     </div>}
    </div>
   </div>
   {/* Balon listesi (bütün sayfalar): numara, tanım, değerler; seçilen satırın sayfası açılır. */}
   <div className="max-h-[84vh] overflow-auto">
    <h3 className="text-sm font-semibold">Balonlar ({rows.length}){unplaced.length>0&&<span className="ml-2 text-xs font-normal text-amber-800">{unplaced.length} tanesinin resimde yeri yok</span>}</h3>
    <ul className="mt-2 space-y-2">{rows.map(r=>{const sel=r.key===selected,variable=r.kind==='variable';return <li key={r.key}
     className={'rounded-lg border p-2 '+(sel?'border-teal-700 bg-teal-50/40':warnings[r.key]||unchecked[r.key]?'border-amber-300 bg-amber-50':'border-stone-200')}
     onClick={()=>{setSelected(r.key);if(r.position&&r.position.page!==pageNo)setPageNo(r.position.page);}}>
     <div className="flex items-center gap-1">
      <input className={small+' !w-12 font-mono font-semibold'} value={r.balloon_no} maxLength={20} disabled={!canEdit} aria-label="Balon no" onChange={e=>patch(r.key,{balloon_no:e.target.value})}/>
      <input className={small+' min-w-0 flex-1'} value={r.description} maxLength={200} disabled={!canEdit} aria-label="Tanım" onChange={e=>patch(r.key,{description:e.target.value})}/>
      <label className="flex items-center gap-0.5 text-[11px]" title="Kritik karakteristik"><input type="checkbox" checked={r.is_key} disabled={!canEdit} onChange={e=>patch(r.key,{is_key:e.target.checked})}/>K</label>
     </div>
     <div className="mt-1 flex items-center gap-1">
      <select className={small+' !w-28'} value={r.kind} disabled={!canEdit} aria-label="Tür" onChange={e=>patch(r.key,{kind:e.target.value})}><option value="variable">Ölçü</option><option value="attribute">Uygun/değil</option></select>
      {['nominal','lower_limit','upper_limit'].map((k,i)=><input key={k} className={small+' !w-16'} inputMode="decimal" placeholder={['Nominal','Alt','Üst'][i]} aria-label={['Nominal','Alt sınır','Üst sınır'][i]}
       value={variable?r[k]:''} disabled={!canEdit||!variable} onChange={e=>patch(r.key,{[k]:e.target.value})}/>)}
      <input className={small+' !w-12'} value={r.unit} maxLength={10} disabled={!canEdit} aria-label="Birim" onChange={e=>patch(r.key,{unit:e.target.value})}/>
     </div>
     <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
      <span>{r.position?'Sayfa '+r.position.page:'Resimde yeri yok'}</span>
      {canEdit&&file&&<span className="flex gap-2">
       <button type="button" className="underline" onClick={e=>{e.stopPropagation();setPlacing(r.key);setAdding(false);}}>{r.position?'Yerini değiştir':'Resme yerleştir'}</button>
       {r.position&&<button type="button" className="underline" onClick={e=>{e.stopPropagation();patch(r.key,{position:null});}}>Resimden kaldır</button>}
       <button type="button" className="text-red-700 underline" onClick={e=>{e.stopPropagation();change(rows.filter(x=>x.key!==r.key));if(sel)setSelected(null);}}>Sil</button></span>}
     </div>
     {unchecked[r.key]&&<div className="mt-2 rounded-md border border-amber-300 bg-white p-2"><img src={unchecked[r.key]} alt="Ölçünün resimdeki yeri" className="max-w-full"/>
      <button type="button" className={button+' mt-2 !px-3 !py-1 !text-xs'} disabled={!canEdit} onClick={e=>{e.stopPropagation();confirm(r.key);}}>Doğru, onayla</button></div>}
     {warnings[r.key]&&<p className="mt-1 text-[11px] text-amber-800">{warnings[r.key].join(' ')}</p>}
    </li>;})}</ul>
   </div>
  </div>
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — PDF balonlama çalışma alanı (K-091). Kaliteci teknik resmin PDF'ini kendi bilgisayarından açar (pdf.js, tarayıcıda),
 * "Ölçüleri bul" vektör PDF'teki ölçü yazılarından balon önerir (balloon-detect.js), taranmış sayfada resimden okunur (balloon-ocr.js, satır satır onay ister), "Balon ekle" ile tıklayarak balon konur, balon ve çizgi
 * ucu sürüklenir, liste yan panelde düzeltilir. "Balonlu PDF indir" dosyayı yalnız bilgisayara indirir (balloon-export.js); "Listeye aktar" satırları ve
 * konumları (0–1) düzenleyiciye verir, kayıt düzenleyicide yapılır. Sunucuya resim gitmez; yalnız dosya adı, SHA-256 özeti ve sayfa sayısı (Q08).
 */
