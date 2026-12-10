// Firma logosu (sipariş formunun sol üst kutusu).
import logo from '../../../assets/admasol-logo.png';
// Düğme sınıfları (teklif ve satış sipariş çıktısıyla aynı).
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
// Biçimler.
const day=value=>value?value.split('-').reverse().join('.'):'';
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const money=value=>Number(value).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:4});
const upper=value=>value?String(value).toLocaleUpperCase('tr-TR'):'';
const join=(...parts)=>parts.filter(Boolean).join('  ·  ');
// Renkler satış sipariş formuyla aynı. Sabit hex: koyu tema çıktıyı etkilemez.
const NAVY='bg-[#16263a] text-white', SOFT='bg-[#cfe3f5]', LABEL='text-[7px] font-bold uppercase tracking-wide text-[#3e5a78]', VALUE='text-[9px] text-[#1e2a36]';
const pill='min-h-[13px] rounded-full border border-[#7fb2dd] px-2 py-[1px]';
function Bar({children}) {
 return <h3 className={`${NAVY} px-3 py-1.5 text-[8.5px] font-bold uppercase tracking-wide`}>{children}</h3>;
}
function Row({label,value,className=''}) {
 return <div className="grid grid-cols-[34%_1fr] items-center gap-2 py-[3px]"><span className={LABEL}>{label}</span><span className={`${VALUE} whitespace-pre-line ${className}`}>{value||''}</span></div>;
}
// Satın alma sipariş formu (tedarikçiye). Tarayıcının yazdır / PDF olarak kaydet'i ile alınır.
// Taslak ve onaylanmış (gönderilmemiş) siparişte "TASLAK", iptal edilende "İPTAL" filigranı basılır.
export default function PurchaseOrderDocument({doc,onClose}) {
 const {item:o,supplier:s,company}=doc, c=company??{};
 const stamp=['draft','approved'].includes(o.status)?'TASLAK':o.status==='cancelled'?'İPTAL':null;
 const head='border-b-2 border-[#2c9ad6] px-1 py-1.5 text-[7.5px]';
 const conditions=[['Para birimi',o.currency],['Beklenen teslim',day(o.expected_on)],['Teslim şartı',upper(o.delivery_terms)],['Ödeme',upper(o.payment_terms)]];
 const notes=o.notes?o.notes.split('\n').map(l=>l.trim().replace(/^[*•-]\s*/,'')).filter(Boolean):[];
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="relative mx-auto max-w-[210mm] bg-white p-[8mm] font-[Arial,sans-serif] text-[#1e2a36] shadow print:shadow-none">
   {stamp&&<div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="-rotate-30 text-[96px] font-black tracking-widest text-red-500/15">{stamp}</span></div>}
   <header className="grid grid-cols-[25%_1fr_25%] items-center">
    <img src={logo} alt={c.short_name||'Firma logosu'} className="h-[16mm] w-auto object-contain"/>
    <div className="text-center"><p className="text-[17px] font-bold text-[#16263a]">{upper(c.short_name)}</p><p className="text-[12px] font-bold text-[#2c9ad6]">SATIN ALMA SİPARİŞİ</p></div>
   </header>
   <section className="mt-3 grid grid-cols-4 gap-1">
    {[['Sipariş no',o.number],['Sipariş tarihi',day(o.ordered_on)],['Tedarikçi teklif no',o.supplier_reference],['Toplam',`${money(o.total)} ${o.currency}`]].map(([label,value])=>
     <div key={label} className={`${SOFT} border-t-[3px] border-[#2c9ad6] px-3 py-1.5`}><p className={LABEL}>{label}</p><p className="mt-1 text-[11px] font-bold text-[#16263a]">{value||''}</p></div>)}
   </section>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    <div className="flex flex-col"><Bar>Alıcı</Bar><div className={`${SOFT} flex-1 px-3 py-1.5`}>
     <Row label="Firma adı" value={upper(c.legal_name)}/>
     <Row label="Adres" value={upper(c.address)}/>
     <Row label="Telefon / mail" value={join(c.phone,c.email)}/>
     <Row label="Vergi dairesi / no" value={join(upper(c.tax_office),c.tax_id)}/>
    </div></div>
    <div className="flex flex-col"><Bar>Tedarikçi</Bar><div className={`${SOFT} flex-1 px-3 py-1.5`}>
     <Row label="Firma adı" value={upper(s.legal_name)}/>
     <Row label="Adres" value={upper(s.address)}/>
     <Row label="Tedarikçi kodu" value={o.supplier.code}/>
     <Row label="Vergi no" value={s.tax_id}/>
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
     <th className={`${head} w-[15%] text-center`}>MALZEME KODU</th>
     <th className={`${head} text-left`}>AÇIKLAMA</th>
     <th className={`${head} w-[8%] text-center`}>ADET</th>
     <th className={`${head} w-[12%] text-center`}>BİRİM FİYAT</th>
     <th className={`${head} w-[13%] text-center`}>TUTAR</th>
     <th className={`${head} w-[10%] text-center`}>TESLİM</th>
    </tr></thead>
    <tbody>{o.lines.map(line=><tr key={line.id} className="break-inside-avoid align-top">
     <td className="p-[2px]"><div className={`${pill} text-center text-[#3e5a78]`}>{line.line_no}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{line.item.code}</div></td>
     <td className="p-[2px]"><div className="rounded-[7px] border border-[#7fb2dd] px-2 py-[1px]">{line.item.name}
      {(line.item.material_grade||line.item.dimensions)&&<span className="block text-[7px] text-[#3e5a78]">{join(line.item.material_grade,line.item.dimensions)}</span>}
      {line.notes&&<span className="block text-[7px] text-[#3e5a78]">{line.notes}</span>}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{quantity(line.quantity)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-right`}>{money(line.unit_price)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-right`}>{money(line.line_total)}</div></td>
     <td className="p-[2px]"><div className={`${pill} text-center`}>{day(line.expected_on??o.expected_on)}</div></td>
    </tr>)}</tbody>
    <tfoot><tr><td colSpan={5} className="p-[2px] text-right text-[8px] font-bold">TOPLAM ({o.currency})</td><td className="p-[2px]"><div className={`${pill} text-right font-bold`}>{money(o.total)}</div></td><td/></tr></tfoot>
   </table>
   <section className="mt-3 break-inside-avoid">
    <div className={`${SOFT} border-l-[3px] border-[#2c9ad6] px-3 py-2`}>
     <p className="text-[7.5px] font-bold text-[#2c9ad6]">EK BİLGİ</p>
     <ul className="mt-1 space-y-0.5 text-[7.5px] leading-snug">
      <li className="flex gap-1.5"><span>•</span><span>Teslimatta irsaliye üzerinde {o.number} sipariş numarası ve lot / heat numarası belirtilmelidir; malzeme sertifikası teslimatla birlikte gönderilmelidir.</span></li>
      {notes.map((line,i)=><li key={i} className="flex gap-1.5"><span>•</span><span>{line}</span></li>)}</ul>
    </div>
   </section>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    {[['Siparişi veren',o.approved_by?upper(o.approved_by):''],['Tedarikçi onayı','']].map(([title,name])=>
     <div key={title}><Bar>{title}</Bar><div className={`${SOFT} px-3 py-1.5`}>
      <div className="grid grid-cols-[34%_1fr] items-center gap-2 border-b border-[#a9c9e6] py-1"><span className={LABEL}>İsim soyisim</span><span className={VALUE}>{name}</span></div>
      <div className="h-[16mm] py-1"><span className={LABEL}>Kaşe / imza</span></div>
     </div></div>)}
   </section>
   <footer className="mt-3 border-b-[3px] border-[#2c9ad6] bg-[#16263a] px-3 py-1.5 text-center text-[7px] text-[#9fb6cc]">{join(c.short_name,c.address,c.email)}</footer>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing özelliği / satın alma sipariş formu çıktısı (K-099). Veri GET /api/v1/purchasing/orders/:id/document'ten (purchasing.orders.read):
 * sipariş ayrıntısı, firma (alıcı) bilgileri ve tedarikçi cari bilgisi. Düzen satış sipariş formuyla aynıdır; fiyat ve toplam bulunur.
 * Gönderilmemiş siparişte TASLAK filigranı basılır. Çıktı dondurulmaz, her açılışta güncel kayıttan üretilir.
 */
