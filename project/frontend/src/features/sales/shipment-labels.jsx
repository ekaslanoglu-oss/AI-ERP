// React kancaları.
import { useState } from 'react';
// Firma logosu (COC ile aynı).
import logo from '../../assets/admasol-logo.png';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
// Firmanın Word şablonlarındaki renkler ("ADMASOL SEVKİYAT TANIMLAMA ETİKETİ", "SEVKIYAT_ETIKETI_…_TEK_ETIKET").
const NAVY='#0B2A5B', TEAL='#008FA8', LABEL='#5B6B82', FIELD='#F1F4F8', INK='#111827', LINE='#D5DCE6', SUB='#7FD3E0';
// Biçimler: büyük A4'e 2 × 2 (105 × 148,5 mm; kalite onay ve paketleyen kutulu, 10 satır), küçük A4'e 2 × 4 (105 × 74,25 mm; 7 satır).
export const LABEL_FORMATS=Object.freeze({
 large:{name:'Büyük (A4\'e 4 etiket, 105 × 148 mm)',perPage:4,height:'148.5mm',rows:10},
 small:{name:'Küçük (A4\'e 8 etiket, 105 × 74 mm)',perPage:8,height:'74.25mm',rows:7},
});
const qtyText=value=>{const n=Number(String(value??'').replace(',','.'));return Number.isFinite(n)&&String(value??'').trim()!==''?n.toLocaleString('tr-TR',{maximumFractionDigits:4}):'';};
const dayText=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'';
const localDate=iso=>iso?new Date(iso).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}):'';
// Varsayılanlar sevkiyattan: tedarikçi firma (firma kısa adı), PO, sevk onay tarihi (kalite onayı), parça / revizyon / kafile / adet.
export function labelDefaults(s) {
 const company=s.certificate?.company;
 return {format:'large',count:1,start:1,supplier:company?.short_name??company?.legal_name??'',po:s.order?.customer_po??'',buyer:'',release:localDate(s.quality_approved_at),
  rows:[{part_no:s.line.part_no,rev:s.line.drawing_revision??'',lot:s.line.lot_no??'',qty:String(Number(s.quantity))}]};
}
// Etiket yazdırma: ayarlar (ekranda) + A4 sayfalar (yazdırılan).
export default function ShipmentLabels({item,onClose}) {
 const [form,setForm]=useState(()=>labelDefaults(item));
 const set=(key,value)=>setForm(current=>({...current,[key]:value}));
 const format=LABEL_FORMATS[form.format], count=Math.min(64,Math.max(1,Number(form.count)||1)), start=Math.min(format.perPage,Math.max(1,Number(form.start)||1));
 const rows=form.rows.slice(0,format.rows), total=rows.reduce((sum,r)=>sum+(Number(String(r.qty).replace(',','.'))||0),0);
 const setRow=(index,key,value)=>set('rows',form.rows.map((r,i)=>i===index?{...r,[key]:value}:r));
 // Sayfa yerleşimi: başlangıç konumundan önceki yerler boş (yarı kullanılmış etiket kağıdı).
 const slots=[...Array(start-1).fill(null),...Array(count).fill(true)], pages=[];
 for(let i=0;i<slots.length;i+=format.perPage) pages.push([...slots.slice(i,i+format.perPage),...Array(Math.max(0,format.perPage-slots.slice(i,i+format.perPage).length)).fill(null)]);
 const data={...form,rows,total};
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 max-w-[210mm] space-y-4 rounded-2xl bg-white p-4 text-sm text-slate-900 shadow">
   <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold">Sevkiyat tanımlama etiketi · {item.number}</h3>
    <div className="flex gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost} onClick={onClose}>Kapat</button></div></div>
   <div className="grid gap-3 sm:grid-cols-3">
    <label className="block"><span className="mb-1 block font-medium">Biçim</span><select className="field" value={form.format} onChange={e=>set('format',e.target.value)}>
     {Object.entries(LABEL_FORMATS).map(([k,v])=><option key={k} value={k}>{v.name}</option>)}</select></label>
    <label className="block"><span className="mb-1 block font-medium">Etiket sayısı (koli)</span><input className="field" type="number" min={1} max={64} value={form.count} onChange={e=>set('count',e.target.value)}/></label>
    <label className="block"><span className="mb-1 block font-medium">Sayfada başlangıç yeri (1–{format.perPage})</span><input className="field" type="number" min={1} max={format.perPage} value={form.start}
     onChange={e=>set('start',e.target.value)}/><span className="mt-1 block text-xs text-slate-500">Yarısı kullanılmış etiket kağıdı için: soldan sağa, yukarıdan aşağı.</span></label>
    <label className="block"><span className="mb-1 block font-medium">Yüklenici firma</span><input className="field" maxLength={60} value={form.supplier} onChange={e=>set('supplier',e.target.value)}/></label>
    <label className="block"><span className="mb-1 block font-medium">Sipariş no / SAT no (PO)</span><input className="field" maxLength={60} value={form.po} onChange={e=>set('po',e.target.value)}/></label>
    <label className="block"><span className="mb-1 block font-medium">Sipariş sorumlusu</span><input className="field" maxLength={60} value={form.buyer} onChange={e=>set('buyer',e.target.value)} placeholder="Boş bırakılırsa elle yazılır"/></label>
    <label className="block"><span className="mb-1 block font-medium">Sevk onay tarihi</span><input className="field" type="date" value={form.release} onChange={e=>set('release',e.target.value)}/></label>
   </div>
   <div><span className="font-medium">Satırlar (her etikette aynı; koli başına adet yazın)</span>
    <table className="mt-2 w-full text-left"><thead className="text-xs text-slate-500"><tr><th className="pr-2">Parça numarası</th><th className="pr-2">Rev.</th><th className="pr-2">Kafile / seri no</th><th className="pr-2">Adet</th><th/></tr></thead>
     <tbody>{form.rows.map((r,i)=><tr key={i}>{['part_no','rev','lot','qty'].map(k=><td key={k} className="py-1 pr-2"><input className="field" value={r[k]} maxLength={60}
      inputMode={k==='qty'?'decimal':undefined} onChange={e=>setRow(i,k,e.target.value)}/></td>)}
      <td>{form.rows.length>1&&<button type="button" className={ghost} onClick={()=>set('rows',form.rows.filter((_,j)=>j!==i))}>Sil</button>}</td></tr>)}</tbody></table>
    {form.rows.length<format.rows&&<button type="button" className={ghost+' mt-2'} onClick={()=>set('rows',[...form.rows,{part_no:'',rev:'',lot:'',qty:''}])}>+ Satır</button>}
    {form.rows.length>format.rows&&<p className="mt-2 text-amber-800">Bu biçimde yalnız ilk {format.rows} satır basılır.</p>}
   </div>
   <p className="text-xs text-slate-500">Yazdırırken kenar boşluğu yok (etiket kağıdı tam A4). Tarayıcının yazdır penceresinde "Ölçek: %100" ve "Arka plan grafikleri" açık olsun.
    Sevk edilen toplam {qtyText(item.quantity)} adet; etiketlerdeki adetler kayda yazılmaz.</p>
  </div>
  {pages.map((page,p)=><article key={p} className="label-sheet mx-auto mb-6 grid w-[210mm] grid-cols-2 bg-white text-black shadow print:mb-0 print:shadow-none" style={{height:'297mm'}}>
   {page.map((slot,i)=><div key={i} style={{height:format.height,overflow:'hidden'}}>{slot&&(form.format==='large'?<LargeLabel d={data}/>:<SmallLabel d={data}/>)}</div>)}
  </article>)}
 </div>;
}
// Alan başlığı + gri kutu (sol turkuaz çizgi).
function Box({label,value,size,strong=true}) {
 const big=size==='large';
 return <div><div style={{fontSize:big?'6.5pt':'5.5pt',fontWeight:700,color:LABEL,lineHeight:big?'9pt':'7pt',padding:'0 2.85pt 0 4.25pt'}}>{label}</div>
  <div style={{height:big?'18pt':'13pt',background:FIELD,borderLeft:`${big?3:2.25}pt solid ${TEAL}`,padding:'0 2.85pt 0 5.65pt',display:'flex',alignItems:'center',overflow:'hidden',whiteSpace:'nowrap',
   fontSize:big?'9.5pt':'8.5pt',fontWeight:strong?700:400,color:INK}}>{value}</div></div>;
}
function Fields({d,size}) {
 const gap=size==='large'?'3pt':'2pt';
 return <div style={{display:'grid',gridTemplateColumns:'55% 45%',columnGap:'2.25pt',rowGap:gap}}>
  <Box size={size} label="YÜKLENİCİ FİRMA  ·  Supplier" value={d.supplier}/><Box size={size} label="SİPARİŞ NO / SAT NO  ·  PO No" value={d.po}/>
  <Box size={size} label="SİPARİŞ SORUMLUSU  ·  Order Contact" value={d.buyer}/><Box size={size} label="SEVK ONAY TARİHİ  ·  Release Date" value={dayText(d.release)}/>
 </div>;
}
// Parça tablosu: lacivert başlık, sabit satır sayısı, toplam adet turkuaz kutuda.
function Lines({d,size,rows}) {
 const big=size==='large', head={background:NAVY,color:'white',fontWeight:700,fontSize:big?'7pt':'5.5pt',height:big?'15pt':'10pt',padding:'0 1.4pt'};
 const cell={borderBottom:`1pt solid ${LINE}`,height:big?'13.5pt':'10.5pt',fontSize:big?'8pt':'7pt',padding:'0 1.4pt',whiteSpace:'nowrap',overflow:'hidden',maxWidth:0};
 const filled=[...d.rows,...Array(Math.max(0,rows-d.rows.length)).fill(null)];
 return <table style={{width:'100%',borderCollapse:'collapse',tableLayout:'fixed'}}>
  <colgroup><col style={{width:'6%'}}/><col style={{width:'38%'}}/><col style={{width:'10.5%'}}/><col style={{width:'29.5%'}}/><col style={{width:'16%'}}/></colgroup>
  <thead><tr><th style={{...head,textAlign:'center'}}>#</th><th style={{...head,textAlign:'left',paddingLeft:'4.25pt'}}>PARÇA NUMARASI</th><th style={{...head,textAlign:'center'}}>REV.</th>
   <th style={{...head,textAlign:'left',paddingLeft:'4.25pt'}}>KAFİLE / SERİ NO</th><th style={{...head,textAlign:'center'}}>ADET</th></tr></thead>
  <tbody>{filled.map((r,i)=><tr key={i}><td style={{...cell,textAlign:'center',color:LABEL}}>{r?i+1:''}</td><td style={{...cell,paddingLeft:'4.25pt',fontWeight:700}}>{r?.part_no}</td>
   <td style={{...cell,textAlign:'center'}}>{r?.rev}</td><td style={{...cell,paddingLeft:'4.25pt'}}>{r?.lot}</td><td style={{...cell,textAlign:'center',fontWeight:700}}>{r?qtyText(r.qty):''}</td></tr>)}
   <tr><td colSpan={4} style={{textAlign:'right',fontWeight:700,color:NAVY,fontSize:big?'7.5pt':'6pt',padding:'0 5.65pt 0 4.25pt',height:big?'16.5pt':'12pt'}}>TOPLAM ADET  ·  TOTAL QTY</td>
    <td style={{background:TEAL,color:'white',textAlign:'center',fontWeight:700,fontSize:big?'10pt':'8pt'}}>{d.total.toLocaleString('tr-TR',{maximumFractionDigits:4})}</td></tr></tbody>
 </table>;
}
// Büyük etiket (Word şablonu: üstte turkuaz çizgi, logo, lacivert başlık bandı, alanlar, 10 satır, kalite onay / paketleyen, alt bant).
function LargeLabel({d}) {
 return <div style={{padding:'13.5pt 14.15pt 0',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',fontFamily:'Arial, Helvetica, sans-serif'}}>
  <div style={{borderBottom:`3pt solid ${TEAL}`}}/>
  <img src={logo} alt="" style={{height:'14mm',width:'auto',objectFit:'contain',alignSelf:'flex-start',margin:'5pt 0 4pt'}}/>
  <div style={{background:NAVY,textAlign:'center',padding:'2pt 0 1pt'}}><div style={{color:'white',fontWeight:700,fontSize:'13pt',lineHeight:'19pt'}}>SEVKİYAT TANIMLAMA ETİKETİ</div>
   <div style={{color:SUB,fontWeight:700,fontSize:'7pt',lineHeight:'12pt'}}>SHIPMENT IDENTIFICATION LABEL</div></div>
  <div style={{marginTop:'5pt'}}><Fields d={d} size="large"/></div>
  <div style={{marginTop:'6pt'}}><Lines d={d} size="large" rows={LABEL_FORMATS.large.rows}/></div>
  <div style={{marginTop:'5pt',display:'grid',gridTemplateColumns:'55% 45%'}}>
   <div style={{fontSize:'6.5pt',fontWeight:700,color:LABEL,padding:'0 4.25pt'}}>KALİTE ONAY  ·  QC Stamp</div><div style={{fontSize:'6.5pt',fontWeight:700,color:LABEL,padding:'0 4.25pt'}}>PAKETLEYEN  ·  Packed by</div>
   <div style={{height:'39pt',border:'1pt dashed #9AA8BA'}}/><div style={{height:'39pt',border:'1pt dashed #9AA8BA',borderLeft:'none'}}/>
  </div>
  <div style={{marginTop:'5pt',background:NAVY,color:'white',textAlign:'center',fontWeight:700,fontSize:'6.5pt',lineHeight:'13pt'}}>ADMASOL HAVACILIK  ·  Advanced Machining Solutions</div>
 </div>;
}
// Küçük etiket (Word şablonu "TEK ETİKET": lacivert çerçeve, turkuaz çizgi, solda logo / sağda başlık, alanlar, 7 satır).
function SmallLabel({d}) {
 return <div style={{padding:'11pt 14.15pt 0',height:'100%',boxSizing:'border-box',fontFamily:'Arial, Helvetica, sans-serif'}}>
  <div style={{border:`1pt solid ${NAVY}`,padding:'2pt 4.95pt 3pt'}}>
   <div style={{borderBottom:`2.25pt solid ${TEAL}`,marginTop:'2pt'}}/>
   <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',height:'24pt',marginTop:'3pt'}}>
    <img src={logo} alt="" style={{height:'7.4mm',width:'auto',objectFit:'contain'}}/>
    <div style={{textAlign:'right'}}><div style={{color:NAVY,fontWeight:700,fontSize:'10.5pt',lineHeight:'12.5pt'}}>SEVKİYAT TANIMLAMA ETİKETİ</div>
     <div style={{color:TEAL,fontWeight:700,fontSize:'5.5pt',lineHeight:'7.5pt'}}>SHIPMENT IDENTIFICATION LABEL</div></div>
   </div>
   <div style={{marginTop:'4pt'}}><Fields d={d} size="small"/></div>
   <div style={{marginTop:'4pt'}}><Lines d={d} size="small" rows={LABEL_FORMATS.small.rows}/></div>
  </div>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — sevkiyat tanımlama etiketi çıktısı (firmanın Word şablonlarından: büyük 4'lü ve küçük 8'li A4 yerleşimi).
 * Varsayılanlar sevkiyattan gelir (firma kısa adı, PO, kalite onay tarihi, parça / revizyon / kafile / adet); hepsi yazdırmadan önce düzeltilebilir ve
 * kayda yazılmaz. Kenar boşluksuz A4 (.label-sheet, index.css @page label). Yalnız tarayıcıda çizilir; backend değişmez.
 */
