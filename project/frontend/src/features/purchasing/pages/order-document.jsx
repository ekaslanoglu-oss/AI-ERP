// Firma logosu (formun sol üst köşesi).
import logo from '../../../assets/admasol-logo.png';
import { appliesTo } from '../requirements.js';
// Düğme sınıfları (teklif ve satış sipariş çıktısıyla aynı).
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
// Biçimler.
const day=value=>value?String(value).slice(0,10).split('-').reverse().join('.'):'';
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const upper=value=>value?String(value).toLocaleUpperCase('tr-TR'):'';
const join=(...parts)=>parts.filter(Boolean).join('  ·  ');
const unique=values=>[...new Set(values.filter(Boolean))];
// Firma formu FRM-05 (Tedarikçi Teknik Talep ve Sipariş Formu) renkleri. Sabit hex: koyu tema çıktıyı etkilemez.
const NAVY='#16263a', BLUE='#2c9ad6', SOFT='#eef5fb', HEAD='#dcebf7', ZEBRA='#f6fafd', GREY='#7d8a99', INK='#1e2a36';
const FORM_CODE='FRM-05  ·  Yayın: 22.05.2023  ·  Rev No / Tarihi: 00 / --';
const box='☐';
// Sabit listeler (formdaki sırayla). Sistemde karşılığı olmayan değerler boş kalır, elle doldurulur.
const REQUIREMENTS=['Teknik resim / 3B model numarası ve revizyonu','Boyutlar ve ölçü toleransları','Geometrik toleranslar','Malzeme cinsi ve kalite sınıfı','Malzeme standardı',
 'Isıl işlem / sertlik','Yüzey pürüzlülüğü','Kaplama / boya / yüzey işlemi','Üretim yöntemi / proses','Montaj ve arayüz gereksinimleri','Elektriksel / elektronik özellikler',
 'Yazılım / donanım sürümü (varsa)','Çalışma ortamı ve çevresel koşullar','Ömür / dayanım beklentisi','Diğer özel gereksinimler'];
const CHECKS=['Malzeme sertifikası','Uygunluk belgesi (CoC)','Ölçüm raporu','İlk ürün muayenesi (FAI)','Tahribatsız muayene (NDT - gerekiyorsa)','Isıl işlem raporu','Kaplama / boya raporu',
 'Fonksiyon / performans test raporu','Seri / parti / lot izlenebilirliği','Üretim ve kontrol kayıtları','Uygunsuzluk bildirimi ve onay süreci','Son kontrol ve sevk onayı'];
const MIN_LINES=15;
const KIND={material:'Malzeme',part:'Hazır parça',subcontract:'Fason',external_process:'Dış proses',service:'Hizmet'};
const MATERIAL={ours:'Malzeme bizden gönderilir',supplier:'Malzeme tedarikçiden'};
const cell='border border-[#c9dcee] px-1.5 py-[3px] align-top';
function Section({children}) {
 return <h3 className="mt-2.5 border-b-2 pb-[2px] text-[8px] font-bold uppercase tracking-wide" style={{borderColor:BLUE,color:NAVY}}>{children}</h3>;
}
function Info({label,value}) {
 return <div className="grid grid-cols-[30%_1fr] gap-2 px-2 py-[3px]" style={{background:SOFT}}>
  <span className="text-[6.5px] font-bold uppercase" style={{color:GREY}}>{label}</span><span className="whitespace-pre-line text-[8px]" style={{color:INK}}>{value||''}</span></div>;
}
function Head({children,className=''}) {
 return <th className={`${cell} text-[6.8px] font-bold uppercase ${className}`} style={{background:HEAD,color:NAVY}}>{children}</th>;
}
// Satın alma sipariş formu (tedarikçiye; FRM-05 düzeni). Tarayıcının yazdır / PDF olarak kaydet'i ile alınır. Fiyat yok (K-110).
// Taslak ve onaylanmış (gönderilmemiş) siparişte "TASLAK", iptal edilende "İPTAL" filigranı basılır.
// Taslak / onaylı (gönderilmemiş) sipariş tedarikçiden fiyat istemek için "teklif talebi" olarak basılır (filigransız); gönderilmiş sipariş "sipariş".
export default function PurchaseOrderDocument({doc,onClose}) {
 const {item:o,supplier:s,company}=doc, c=company??{}, contact=s.contact??{};
 // Tedarikçi teklifi (K-112; kind 'quote') her durumda teklif talebi olarak basılır; tarih istek tarihidir.
 const quote=o.kind==='quote', inquiry=quote||['draft','approved'].includes(o.status), stamp=o.status==='cancelled'?'İPTAL':null;
 const workOrders=unique(o.lines.map(l=>l.work_order?.number)).join(', ');
 const grades=unique(o.lines.map(l=>l.item?.material_grade)).join(', ');
 const lines=[...o.lines,...Array.from({length:Math.max(0,MIN_LINES-o.lines.length)},()=>null)];
 // F tablosu siparişin kalite şartlarından işaretlenir (K-144). Tedarikçi teklifinde ve önceki siparişlerde şart kaydı yoktur: malzeme sertifikası ve izlenebilirlik eskisi gibi basılır.
 const terms=o.quality_requirements??null, kinds=unique(o.lines.map(l=>l.kind));
 const checkValues=terms?Object.fromEntries(terms.map((r,i)=>[r.form_row,i+1]).filter(([row])=>row).map(([row,no])=>[row-1,['Evet',row===9?`İrsaliyede ${o.number} ve lot / heat no`:`Kalite şartı ${no}`,row===11?'':'Sevkiyatta']]))
  :{0:['Evet','Teslimatla birlikte','Sevkiyatta'],8:['Evet',`İrsaliyede ${o.number} ve lot / heat no`,'Sevkiyatta']};
 const special=[quote&&o.reply_by&&`Teklifinizi ${day(o.reply_by)} tarihine kadar birim fiyat ve teslim süresiyle bildiriniz.`,o.supplier_reference&&`Tedarikçi teklif no: ${o.supplier_reference}`,o.expected_on&&`Beklenen teslim: ${day(o.expected_on)}`,
  o.payment_terms&&`Ödeme: ${o.payment_terms}`].filter(Boolean).join('\n');
 const signer=upper(o.approved_by??o.created_by);
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="relative mx-auto max-w-[210mm] bg-white p-[7mm] font-[Arial,sans-serif] shadow print:shadow-none" style={{color:INK}}>
   {stamp&&<div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="-rotate-30 text-[96px] font-black tracking-widest text-red-500/15">{stamp}</span></div>}
   <header className="grid grid-cols-[28%_1fr_28%] items-start">
    <img src={logo} alt={c.short_name||'Firma logosu'} className="h-[13mm] w-auto object-contain"/>
    <div className="pt-1 text-center"><p className="text-[16px] font-bold" style={{color:NAVY}}>{upper(c.short_name)} MÜHENDİSLİK</p>
     <p className="text-[10.5px] font-bold" style={{color:BLUE}}>TEDARİKÇİ TEKNİK TALEP VE SİPARİŞ FORMU</p>
     <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wide" style={{color:NAVY}}>{inquiry?'Teklif talebi':'Sipariş'}</p></div>
    <p className="text-right text-[6.5px]" style={{color:GREY}}>{FORM_CODE}</p>
   </header>
   <section className="mt-2 grid grid-cols-4" style={{background:NAVY}}>
    {[['Talep / sipariş no',o.number],['Talep / sipariş tarihi',day(quote?o.requested_on??o.created_at:inquiry?o.created_at:o.ordered_on??o.created_at)],['Proje / iş paketi adı',workOrders],['Gizlilik sınıfı','']].map(([label,value])=>
     <div key={label} className="px-2.5 py-1.5"><p className="text-[6.5px] font-bold uppercase" style={{color:'#9fb6cc'}}>{label}</p><p className="mt-0.5 min-h-[12px] text-[10px] font-bold text-white">{value}</p></div>)}
   </section>
   <section className="mt-2.5 grid grid-cols-2 gap-3 break-inside-avoid">
    <div><p className="mb-[2px] text-[7.5px] font-bold" style={{color:BLUE}}>A. TALEP EDEN FİRMA BİLGİLERİ</p><div className="space-y-px">
     <Info label="Firma / birim" value={upper(c.legal_name)}/><Info label="İlgili kişi" value={signer}/><Info label="E-posta / tel" value={join(c.email,c.phone)}/></div></div>
    <div><p className="mb-[2px] text-[7.5px] font-bold" style={{color:BLUE}}>B. TEDARİKÇİ BİLGİLERİ</p><div className="space-y-px">
     <Info label="Tedarikçi unvanı" value={upper(s.legal_name)}/><Info label="İlgili kişi" value={upper(contact.name)}/><Info label="E-posta / tel" value={join(contact.email,contact.phone)}/></div></div>
   </section>
   <Section>C. Talebin amacı ve kapsamı</Section>
   <div className="mt-1 space-y-px">
    <Info label="Talep türü" value={`${box} Numune     ${box} Seri üretim     ${box} Revizyon / tekrar sipariş`}/>
    <Info label="Ürün grubu" value={`${box} Talaşlı imalat     ${box} Sac metal     ${box} Mekanik montaj     ${box} Elektronik     ${box} Diğer:`}/>
    <Info label="Teknik dokümanlar" value={`${box} Teknik resim     ${box} 3B model     ${box} Şartname     ${box} Referans numune     ${box} Diğer:`}/>
    <Info label="Genel açıklama" value={o.notes}/>
   </div>
   <Section>D. Ürün / parça kalemleri</Section>
   <table className="mt-1 w-full border-collapse text-[7.5px]">
    <thead><tr><Head className="w-[4%] text-center">#</Head><Head className="text-left">Ürün / parça adı</Head><Head className="w-[15%] text-left">Parça / stok no</Head>
     <Head className="w-[6%] text-center">Rev.</Head><Head className="w-[8%] text-center">Miktar</Head><Head className="w-[7%] text-center">Birim</Head>
     <Head className="w-[12%] text-center">İstenen teslim tarihi</Head><Head className="w-[20%] text-left">Açıklama</Head></tr></thead>
    <tbody>{lines.map((l,i)=><tr key={l?.id??'empty-'+i} className="break-inside-avoid" style={{background:i%2?ZEBRA:'#fff'}}>
     <td className={`${cell} text-center`} style={{color:GREY}}>{i+1}</td>
     <td className={cell}>{l&&(l.item?<>{l.item.name}{(l.item.material_grade||l.item.dimensions)&&<span className="block text-[6.5px]" style={{color:GREY}}>{join(l.item.material_grade,l.item.dimensions)}</span>}</>
      :l.operation?<>{l.work_order?.part_name??l.work_order?.part_no}<span className="block text-[6.5px]" style={{color:GREY}}>{join(KIND[l.kind],l.operation.name,MATERIAL[l.material_from])}</span></>
      :<>{l.description}<span className="block text-[6.5px]" style={{color:GREY}}>{KIND[l.kind]}</span></>)}</td>
     <td className={`${cell} font-mono`}>{l&&(l.item?.code??l.work_order?.part_no)}</td>
     <td className={cell}/>
     <td className={`${cell} text-center font-semibold`}>{l&&quantity(l.quantity)}</td>
     <td className={`${cell} text-center`}>{l&&'Adet'}</td>
     <td className={`${cell} text-center`}>{l&&day(l.expected_on??o.expected_on)}</td>
     <td className={cell}>{l&&join(l.notes,l.request?.number,l.work_order?.number)}</td></tr>)}</tbody>
   </table>
   <Section>E. Teknik gereksinimler (İlgili olmayan alanlara 'Uygulanamaz' yazınız)</Section>
   <table className="mt-1 w-full border-collapse text-[7.5px] break-inside-avoid">
    <thead><tr><Head className="w-[4%] text-center">#</Head><Head className="w-[30%] text-left">Gereksinim başlığı</Head><Head className="text-left">İstenen özellik / değer</Head>
     <Head className="w-[18%] text-left">Referans doküman / standart</Head><Head className="w-[11%] text-center">Zorunluluk</Head><Head className="w-[16%] text-left">Açıklama / not</Head></tr></thead>
    <tbody>{REQUIREMENTS.map((title,i)=><tr key={title} style={{background:i%2?ZEBRA:'#fff'}}>
     <td className={`${cell} text-center`} style={{color:GREY}}>{i+1}</td><td className={cell}>{title}</td>
     <td className={cell}>{i===3?grades:''}</td><td className={cell}/><td className={cell}/><td className={cell}/></tr>)}</tbody>
   </table>
   <Section>F. Kalite, muayene ve belgelendirme</Section>
   <table className="mt-1 w-full border-collapse text-[7.5px] break-inside-avoid">
    <thead><tr><Head className="w-[4%] text-center">#</Head><Head className="w-[30%] text-left">Kontrol / belge</Head><Head className="w-[10%] text-center">Gerekli mi?</Head>
     <Head className="text-left">Kabul kriteri / açıklama</Head><Head className="w-[14%] text-center">Sunum aşaması</Head><Head className="w-[16%] text-left">Notlar</Head></tr></thead>
    <tbody>{CHECKS.map((title,i)=>{const [need,criterion,stage]=checkValues[i]??[];return <tr key={title} style={{background:i%2?ZEBRA:'#fff'}}>
     <td className={`${cell} text-center`} style={{color:GREY}}>{i+1}</td><td className={cell}>{title}</td>
     <td className={`${cell} text-center`}>{need}</td><td className={cell}>{criterion}</td><td className={`${cell} text-center`}>{stage}</td><td className={cell}/></tr>;})}</tbody>
   </table>
   {terms?.length>0&&<div className="mt-1 break-inside-avoid border border-[#c9dcee] px-2 py-1.5 text-[7.5px]"><p className="font-bold uppercase" style={{color:NAVY}}>Kalite şartları (tedarikçi siparişi kabul ederek bu şartlara uyar)</p>
    <ol className="mt-1 list-decimal space-y-[1px] pl-4">{terms.map(r=>{const own=appliesTo(r,kinds);return <li key={r.id}>{r.name}{own.length>0&&<span style={{color:GREY}}> ({own.map(k=>KIND[k]).join(', ')})</span>}</li>;})}</ol></div>}
   <Section>G. Teslimat ve ambalaj koşulları</Section>
   <div className="mt-1 grid grid-cols-4 gap-px break-inside-avoid">
    {[['Teslimat yeri',upper(c.address)],['Nakliye / sevk şekli',upper(o.delivery_terms)],['Kısmi teslimat',`${box} Kabul  ${box} Ret  ${box} Onaylı`],['Ekler / doküman listesi','']].map(([label,value])=>
     <div key={label} className="px-2 py-1" style={{background:SOFT}}><p className="text-[6.5px] font-bold uppercase" style={{color:GREY}}>{label}</p><p className="mt-0.5 min-h-[18px] text-[7.5px]">{value}</p></div>)}
   </div>
   <div className="mt-px grid grid-cols-2 gap-px break-inside-avoid">
    <Info label="Ambalajlama şartı" value="Hasar, korozyon ve karışmaya karşı koruyucu"/>
    <Info label="Etiketleme bilgileri" value="Parça no, revizyon, miktar, lot / seri no vb."/>
    <Info label="Sevkiyat belgeleri" value="İrsaliye, paket listesi, uygunluk belgeleri vb."/>
    <Info label="Özel notlar / talimatlar" value={special}/>
   </div>
   <section className="mt-3 grid grid-cols-2 gap-3 break-inside-avoid">
    {[['Talep eden firma onayı',signer],['Tedarikçi onayı','']].map(([title,name])=>
     <div key={title}><p className="mb-[2px] border-b-2 pb-[2px] text-[7.5px] font-bold uppercase" style={{borderColor:BLUE,color:NAVY}}>{title}</p>
      <Info label="Yetkili adı soyadı" value={name}/>
      <div className="mt-px h-[14mm] px-2 py-[3px]" style={{background:SOFT}}><span className="text-[6.5px] font-bold uppercase" style={{color:GREY}}>Unvan / kaşe / imza / tarih</span></div></div>)}
   </section>
   <footer className="mt-3 px-3 py-1.5 text-center text-[6.8px]" style={{background:NAVY,color:'#9fb6cc'}}>{join(c.short_name,c.address,c.email)}</footer>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing özelliği / satın alma sipariş formu çıktısı (K-099, K-110). Düzen firmanın FRM-05 "Tedarikçi Teknik Talep ve Sipariş Formu"dur.
 * Veri GET /api/v1/purchasing/orders/:id/document'ten (purchasing.orders.read): sipariş, firma (talep eden) bilgileri, tedarikçi cari bilgisi ve ilk ilgili kişisi.
 * Sistemde olan bilgiler doldurulur (no, tarih, iş emri, firma / tedarikçi, kalemler, teslimat, malzeme cinsi, sertifika / lot şartı); geri kalan kutular elle
 * doldurulmak üzere boş basılır. Fiyat yoktur. Gönderilmemiş siparişte TASLAK filigranı basılır. Çıktı her açılışta güncel kayıttan üretilir.
 */
