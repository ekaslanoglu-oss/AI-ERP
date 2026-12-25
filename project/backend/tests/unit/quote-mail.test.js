import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { quoteMailDocument,quoteEmailTemplate,decimalText } from '../../src/modules/sales/quote-mail-template.js';
import { buildQuoteMailPdf } from '../../src/modules/sales/quote-mail-pdf.js';

// Uydurma teklif belgesi (sales.quote_revisions.snapshot biçimi).
const line=(no,extra={})=>({line_no:no,part_no:'PRC-'+no,drawing_revision:'B',description:'Gövde',quantity:'10.0000',unit_price:'1234.5',line_total:'12345',...extra});
const snapshot=(extra={})=>({number:'ABC-001',display_number:'ABC-001-2KLM',revision:1,currency:'USD',vat_rate:'20',quote_date:'2026-12-01',valid_until:'2026-12-04',validity_days:3,
 lead_time_value:4,lead_time_unit:'week',delivery_place:'Ankara',freight_by:'buyer',payment_terms:'30 gün',customer_rfq_no:'RFQ-7',notes:'Şartname ĞÜŞİÖÇ ğüşıöç',
 supplier:{legal_name:'Örnek Havacılık Ltd. Şti.',email:'satis@example.test',contact_name:'Ayşe Işık'},
 customer:{legal_name:'Müşteri A.Ş.',contact_name:'Çağrı Öztürk',contact_email:'cagri@example.test'},
 lines:[line(1)],totals:{subtotal:'12345',vat_amount:'2469',total:'14814'},costing:[{note:'GIZLI-MALIYET',unit_cost:'987.65'}],...extra});

// Üretilen PDF'i okur: çapraz tablo konumları, sayfa sayısı ve ToUnicode ile çözülen metin.
function readPdf(bytes) {
 const raw=bytes.toString('latin1');
 assert.ok(raw.startsWith('%PDF-1.'));assert.match(raw,/%%EOF\s*$/);
 const start=Number(/startxref\s+(\d+)/.exec(raw)[1]);assert.equal(raw.slice(start,start+4),'xref');
 [...raw.slice(start).matchAll(/^(\d{10}) \d{5} n/gm)].forEach((m,i)=>assert.ok(raw.slice(Number(m[1])).startsWith(`${i+1} 0 obj`),'nesne konumu '+(i+1)));
 const streams=[...raw.matchAll(/\/Length (\d+)[^>]*>>\s*stream\r?\n/g)].map(m=>{const from=m.index+m[0].length,part=bytes.subarray(from,from+Number(m[1]));
  return m[0].includes('FlateDecode')?inflateSync(part).toString('latin1'):part.toString('latin1');});
 const cmap=new Map([...streams.find(s=>s.includes('beginbfchar')).matchAll(/<([0-9a-f]{2})> <([0-9a-f]{4})>/g)].map(m=>[m[1],String.fromCharCode(parseInt(m[2],16))]));
 const text=streams.flatMap(s=>[...s.matchAll(/<([0-9a-f]*)> Tj/g)].map(m=>(m[1].match(/../g)??[]).map(c=>cmap.get(c)).join(''))).join('\n');
 return {pages:Number(/\/Type \/Pages[^>]*\/Count (\d+)/.exec(raw)[1]),text};
}

test('Teklif PDF: geçerli dosya, Türkçe harfler, tutarlar; maliyet yok',()=>{
 const {pages,text}=readPdf(buildQuoteMailPdf(quoteMailDocument(snapshot(),'tr')));
 assert.ok(pages<=2,'sayfa '+pages);
 for(const part of ['TEKLİF FORMU','ABC-001-2KLM','Örnek Havacılık Ltd. Şti.','Müşteri A.Ş.','ĞÜŞİÖÇ ğüşıöç','1.234,50 USD','14.814,00 USD','PRC-1 / Rev. B','01.12.2026']) assert.ok(text.includes(part),part);
 for(const secret of ['GIZLI','987']) assert.ok(!text.includes(secret),secret);
});
test('Teklif PDF: aynı teklif aynı dosyayı üretir; dil ve tutar değişince dosya değişir',()=>{
 const pdf=(s,l='tr')=>buildQuoteMailPdf(quoteMailDocument(s,l));
 assert.ok(pdf(snapshot()).equals(pdf(snapshot())));
 assert.ok(!pdf(snapshot()).equals(pdf(snapshot({totals:{subtotal:'12345',vat_amount:'2469',total:'14815'}}))));
 const {text}=readPdf(pdf(snapshot(),'en'));
 for(const part of ['QUOTATION','1,234.50 USD','14,814.00 USD']) assert.ok(text.includes(part),part);
});
test('Teklif PDF: çok kalemli ve uzun açıklamalı teklifte hiçbir satır kaybolmaz',()=>{
 const lines=Array.from({length:120},(_,i)=>line(i+1,{part_no:`KOD-${String(i+1).padStart(3,'0')}`}));
 lines[60].description=Array.from({length:60},(_,i)=>'kelime'+String(i).padStart(2,'0')).join(' ');
 const {pages,text}=readPdf(buildQuoteMailPdf(quoteMailDocument(snapshot({lines}))));
 assert.ok(pages>3,'sayfa '+pages);
 for(const l of lines) assert.ok(text.includes(l.part_no),l.part_no);
 for(let i=0;i<60;i++) assert.ok(text.includes('kelime'+String(i).padStart(2,'0')),'kelime '+i);
});
test('Teklif PDF: yazılamayan karakter sessizce bozulmaz, hata verir',()=>{
 assert.throws(()=>buildQuoteMailPdf(quoteMailDocument(snapshot({notes:'漢字'}))),{code:'QUOTE_MAIL_PDF_UNSUPPORTED_CHAR'});
});
test('Teklif e-postası: alıcı zorunlu, eksik belge reddedilir',()=>{
 for(const contact_email of [null,'','adres-degil']) assert.throws(()=>quoteMailDocument(snapshot({customer:{legal_name:'M',contact_email}})),{code:'QUOTE_MAIL_RECIPIENT_REQUIRED'});
 for(const extra of [{lines:[]},{totals:null},{currency:'XXX'},{supplier:null}]) assert.throws(()=>quoteMailDocument(snapshot(extra)),{code:'QUOTE_MAIL_DOCUMENT_INVALID'});
});
test('Teklif e-postası: HTML kaçışı, konu ve maliyetin sızmaması',()=>{
 const mail=quoteEmailTemplate(quoteMailDocument(snapshot({customer:{legal_name:'M',contact_name:'<script>x</script>',contact_email:'a@example.test'}})));
 assert.ok(!mail.htmlContent.includes('<script>x')&&mail.htmlContent.includes('&lt;script&gt;x'));
 assert.ok(mail.subject.includes('ABC-001-2KLM'));
 assert.ok(!JSON.stringify(mail).includes('GIZLI')&&!JSON.stringify(mail).includes('987.65'));
});
test('Tutar yazımı ondalıkları yuvarlamaz',()=>{
 assert.deepEqual([decimalText('1234567.8','tr',2),decimalText('1234567.8','en',2),decimalText('0.12345','tr',2),decimalText('99999999999999999.99','tr',2)],
  ['1.234.567,80','1,234,567.80','0,12345','99.999.999.999.999.999,99']);
 assert.throws(()=>decimalText('abc'),{code:'QUOTE_MAIL_DOCUMENT_INVALID'});
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / teklif e-postasının PDF eki ve metni (saf, DB'siz). Veriler uydurmadır.
 */
