// Firma logosu (sipariş formunun sol üst kutusu).
import logo from '../../../assets/admasol-logo.png';
// Düğme sınıfları (teklif çıktısıyla aynı).
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
// Seçenek adları.
const FREIGHT={supplier:'Tarafımıza ait',customer:'Müşteriye ait'};
const STAGES={pre:'Talaşlı imalat öncesi',post:'Talaşlı imalat sonrası'};
// Biçimler.
const day=value=>value?value.split('-').reverse().join('.'):'';
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const money=(value,currency)=>value===null||value===undefined||value===''?'':new Intl.NumberFormat('tr-TR',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:4}).format(Number(value));
const upper=value=>value?String(value).toLocaleUpperCase('tr-TR'):'';
const join=(...parts)=>parts.filter(Boolean).join('  ·  ');
// Renkler teklif formuyla (FRM-04) aynı. Sabit hex: koyu tema çıktıyı etkilemez.
const NAVY='bg-[#16263a] text-white', SOFT='bg-[#cfe3f5]', LABEL='text-[7px] font-bold uppercase tracking-wide text-[#3e5a78]', VALUE='text-[9px] text-[#1e2a36]';
const pill='min-h-[13px] rounded-full border border-[#7fb2dd] px-2 py-[1px]';
// Lacivert başlık bandı.
function Bar({children}) {
 return <h3 className={`${NAVY} px-3 py-1.5 text-[8.5px] font-bold uppercase tracking-wide`}>{children}</h3>;
}
// Firma kutusundaki etiket / değer satırı.
function Row({label,value,className=''}) {
 return <div className="grid grid-cols-[34%_1fr] items-center gap-2 py-[3px]"><span className={LABEL}>{label}</span><span className={`${VALUE} whitespace-pre-line ${className}`}>{value||''}</span></div>;
}
// Sipariş formu (müşteriye sipariş onayı). Tarayıcının yazdır / PDF olarak kaydet'i ile alınır.
// Taslak siparişte "TASLAK", iptal edilende "İPTAL" filigranı basılır.
export default function OrderDocument({doc,onClose}) {
 const {order:o,supplier,customer:c,form={}}=doc, s=supplier??{}, cur=o.currency;
 const formLine=join(form?.code,form?.published_on&&`Yayın: ${day(form.published_on)}`,form?.revision&&`Rev No: ${form.revision}`);
 const vatLabel=Number(o.vat_rate).toLocaleString('tr-TR',{maximumFractionDigits:2});
 const conditions=[['Sipariş termini',day(o.due_date)],['Teslimat yeri',upper(o.delivery_place)],['Nakliye',upper(FREIGHT[o.freight_by])],['Ödeme',upper(o.payment_terms)]];
 const stamp=o.status==='draft'?'TASLAK':o.status==='cancelled'?'İPTAL':null;
 const head='border-b-2 border-[#2c9ad6] px-1 py-1.5 text-[7.5px]';
 const material=line=>[line.material_grade,line.material_standard,line.material_size].filter(Boolean).join(' · ');
 const processes=line=>line.processes.map(p=>`${p.name}${p.standard?` (${p.standard})`:''} – ${STAGES[p.stage]??''}`).join(', ');
 const notes=o.notes?o.notes.split('\n').map(l=>l.trim().replace(/^[*•-]\s*/,'')).filter(Boolean):[];
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="relative mx-auto max-w-[210mm] bg-white p-[8mm] font-[Arial,sans-serif] text-[#1e2a36] shadow print:shadow-none">
   {stamp&&<div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="-rotate-30 text-[96px] font-black tracking-widest text-red-500/15">{stamp}</span></div>}
   {formLine&&<p className="text-right text-[7px] text-[#3e5a78]">{formLine}</p>}
   <header className="grid grid-cols-[25%_1fr_25%] items-center">
    <img src={logo} alt={s.short_name||'Firma logosu'} className="h-[16mm] w-auto object-contain"/>
    <div className="text-center"><p className="text-[17px] font-bold text-[#16263a]">{upper(s.short_name)}</p><p className="text-[12px] font-bold text-[#2c9ad6]">SİPARİŞ FORMU</p></div>
   </header>
   <section className="mt-3 grid grid-cols-4 gap-1">
    {[['Sipariş no (iş emri)',o.work_order_number],['Müşteri sipariş no (PO)',o.customer_po],['Sipariş tarihi',day(o.order_date)],['Teklif no',o.quote.number+(o.quote.revision>0?`-R${o.quote.revision}`:'')]].map(([label,value])=>
     <div key={label} className={`${SOFT} border-t-[3px] border-[#2c9ad6] px-3 py-1.5`}><p className={LABEL}>{label}</p><p className="mt-1 text-[11px] font-bold text-[#16263a]">{value||''}</p></div>)}
   </section>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    <div className="flex flex-col"><Bar>Tedarikçi</Bar><div className={`${SOFT} flex-1 px-3 py-1.5`}>
     <Row label="Firma adı" value={upper(s.legal_name)}/>
     <Row label="Adres" value={upper(s.address)}/>
     <Row label="İlgili kişi" value={upper(s.contact_name)}/>
     <Row label="Mail" value={s.email} className="!text-[#0f5e9c]"/>
     <Row label="Vergi dairesi / no" value={join(upper(s.tax_office),s.tax_id)}/>
     <Row label="Banka" value={s.bank?upper([s.bank.bank_name,s.bank.branch].filter(Boolean).join(' / ')):''}/>
     <Row label="IBAN" value={s.bank?.iban?.replace(/(.{4})/g,'$1 ').trim()}/>
    </div></div>
    <div className="flex flex-col"><Bar>Müşteri</Bar><div className={`${SOFT} flex-1 px-3 py-1.5`}>
     <Row label="Firma adı" value={upper(c.legal_name)}/>
     <Row label="Adres" value={upper(c.address)}/>
     <Row label="İlgili kişi" value={upper(c.contact_name)}/>
     <Row label="Mail" value={c.contact_email} className="!text-[#0f5e9c]"/>
     <Row label="Vergi dairesi / no" value={join(upper(c.tax_office),c.tax_id)}/>
    </div></div>
   </section>
   <section className="mt-3 break-inside-avoid">
    <Bar>Sipariş koşulları</Bar>
    <div className="mt-1 grid grid-cols-4 gap-1">{conditions.map(([label,value])=>
     <div key={label} className={`${SOFT} border-l-[3px] border-[#2c9ad6] px-3 py-1.5`}><p className={LABEL}>{label}</p><p className="mt-1 text-[9.5px] font-bold text-[#16263a]">{value}</p></div>)}</div>
   </section>
   <table className="mt-3 w-full border-collapse text-[8px]">
    <thead><tr className={NAVY}>
     <th className={`${head} w-[5%] text-center`}>#</th>
     <th className={`${head} w-[15%] text-center`}>PARÇA NO</th>
     <th className={`${head} text-left`}>AÇIKLAMA / MALZEME</th>
     <th className={`${head} w-[8%] text-center`}>ADET</th>
     <th className={`${head} w-[10%] text-center`}>TERMİN</th>
     <th className={`${head} w-[13%] text-right`}>BİRİM FİYAT</th>
     <th className={`${head} w-[14%] text-right`}>TOPLAM</th>
    </tr></thead>
    <tbody>{o.lines.map(line=><tr key={line.id} className="break-inside-avoid align-top">
     <td className="p-[2px]"><div className={`${pill} text-center text-[#3e5a78]`}>{line.line_no}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{line.part_no}{line.drawing_revision&&<span className="text-[#3e5a78]"> (Rev. {line.drawing_revision})</span>}</div></td>
     <td className="p-[2px]"><div className="rounded-[7px] border border-[#7fb2dd] px-2 py-[1px]">{line.description}
      {material(line)&&<span className="block text-[7px] text-[#3e5a78]">Malzeme: {material(line)}</span>}
      {line.lot_no&&<span className="block text-[7px] text-[#3e5a78]">Kafile no: {line.lot_no}</span>}
      {line.processes.length>0&&<span className="block text-[7px] text-[#3e5a78]">Dış proses: {processes(line)}</span>}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{quantity(line.quantity)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{day(line.effective_due_date)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-right`}>{money(line.unit_price,cur)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-right font-bold`}>{money(line.line_total,cur)}</div></td>
    </tr>)}</tbody>
   </table>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    <div className={`${SOFT} border-l-[3px] border-[#2c9ad6] px-3 py-2`}>
     <p className="text-[7.5px] font-bold text-[#2c9ad6]">EK BİLGİ</p>
     <ul className="mt-1 space-y-0.5 text-[7.5px] leading-snug">
      <li className="flex gap-1.5"><span>•</span><span>{o.customer_po} nolu siparişinize istinaden düzenlenmiştir.</span></li>
      {notes.map((line,i)=><li key={i} className="flex gap-1.5"><span>•</span><span>{line}</span></li>)}</ul>
    </div>
    <div className="self-start">
     <div className={`${SOFT} flex items-center justify-between border-b border-[#a9c9e6] px-3 py-2 text-[#16263a]`}><span className="text-[9px] font-bold">GENEL TOPLAM</span><span className="text-[11px] font-bold">{money(o.subtotal,cur)}</span></div>
     <div className="flex items-center justify-between bg-[#2c9ad6] px-3 py-2.5 text-white"><span className="text-[9px] font-bold">KDV DAHİL <span className="ml-2 text-[#ddeffa]">(%{vatLabel})</span></span><span className="text-[13px] font-bold">{money(o.total,cur)}</span></div>
    </div>
   </section>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    {[['Siparişi onaylayan (tedarikçi)',upper(s.contact_name)],['Müşteri onayı','']].map(([title,name])=>
     <div key={title}><Bar>{title}</Bar><div className={`${SOFT} px-3 py-1.5`}>
      <div className="grid grid-cols-[34%_1fr] items-center gap-2 border-b border-[#a9c9e6] py-1"><span className={LABEL}>İsim soyisim</span><span className={VALUE}>{name}</span></div>
      <div className="h-[16mm] py-1"><span className={LABEL}>Kaşe / imza</span></div>
     </div></div>)}
   </section>
   <footer className="mt-3 border-b-[3px] border-[#2c9ad6] bg-[#16263a] px-3 py-1.5 text-center text-[7px] text-[#9fb6cc]">{join(s.short_name,s.address,s.email)}</footer>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales özelliği / sipariş formu çıktısı. Veri GET /api/v1/sales/orders/:id/document'ten (sales.orders.read) gelir:
 * sipariş ayrıntısı (iptal edilen kalemler hariç), firma (tedarikçi) ve müşteri cari bilgisi, Firma bilgileri'ndeki sipariş formu doküman kodu.
 * Düzen teklif formuyla (FRM-04) aynıdır; çıktı dondurulmaz, her açılışta güncel kayıttan üretilir.
 */
