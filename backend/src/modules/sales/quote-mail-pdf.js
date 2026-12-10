// Küçük, bağımsız PDF üreticisi: standart Courier fontları ve Türkçe/Latin glyph kodlaması.
// Dış dosya, font paketi, tarayıcı, shell veya müşteri maliyet alanı kullanmaz.
import { HttpError } from '../../core/http-error.js';
import { deflateSync } from 'node:zlib';
const glyphs=new Map(Object.entries({
 ' ':'space','¡':'exclamdown','¢':'cent','£':'sterling','¤':'currency','¥':'yen','¦':'brokenbar','§':'section','¨':'dieresis','©':'copyright','ª':'ordfeminine','«':'guillemotleft','¬':'logicalnot','®':'registered','¯':'macron','°':'degree','±':'plusminus','²':'twosuperior','³':'threesuperior','´':'acute','µ':'mu','¶':'paragraph','·':'periodcentered','¸':'cedilla','¹':'onesuperior','º':'ordmasculine','»':'guillemotright','¼':'onequarter','½':'onehalf','¾':'threequarters','¿':'questiondown',
 'À':'Agrave','Á':'Aacute','Â':'Acircumflex','Ã':'Atilde','Ä':'Adieresis','Å':'Aring','Æ':'AE','Ç':'Ccedilla','È':'Egrave','É':'Eacute','Ê':'Ecircumflex','Ë':'Edieresis','Ì':'Igrave','Í':'Iacute','Î':'Icircumflex','Ï':'Idieresis','Ð':'Eth','Ñ':'Ntilde','Ò':'Ograve','Ó':'Oacute','Ô':'Ocircumflex','Õ':'Otilde','Ö':'Odieresis','×':'multiply','Ø':'Oslash','Ù':'Ugrave','Ú':'Uacute','Û':'Ucircumflex','Ü':'Udieresis','Ý':'Yacute','Þ':'Thorn','ß':'germandbls',
 'à':'agrave','á':'aacute','â':'acircumflex','ã':'atilde','ä':'adieresis','å':'aring','æ':'ae','ç':'ccedilla','è':'egrave','é':'eacute','ê':'ecircumflex','ë':'edieresis','ì':'igrave','í':'iacute','î':'icircumflex','ï':'idieresis','ð':'eth','ñ':'ntilde','ò':'ograve','ó':'oacute','ô':'ocircumflex','õ':'otilde','ö':'odieresis','÷':'divide','ø':'oslash','ù':'ugrave','ú':'uacute','û':'ucircumflex','ü':'udieresis','ý':'yacute','þ':'thorn','ÿ':'ydieresis',
 'Ğ':'Gbreve','ğ':'gbreve','İ':'Idotaccent','ı':'dotlessi','Ş':'Scedilla','ş':'scedilla','Š':'Scaron','š':'scaron','Ž':'Zcaron','ž':'zcaron','Œ':'OE','œ':'oe','Ÿ':'Ydieresis','€':'Euro','–':'endash','—':'emdash','‘':'quoteleft','’':'quoteright','“':'quotedblleft','”':'quotedblright','‚':'quotesinglbase','„':'quotedblbase','…':'ellipsis','•':'bullet','™':'trademark','‰':'perthousand','ƒ':'florin','‹':'guilsinglleft','›':'guilsinglright','ˆ':'circumflex','˜':'tilde','⁄':'fraction','ﬁ':'fi','ﬂ':'fl'
}));
const ink='0.09 0.16 0.24',muted='0.28 0.38 0.47',navy='0.06 0.17 0.29',pale='0.94 0.96 0.98',white='1 1 1',blue='0.12 0.39 0.61';
const clean=value=>String(value??'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,' ');
function wrap(value,width){
 const lines=[];
 for(const paragraph of clean(value).split('\n')){
  let current='';const words=paragraph.trim().split(/\s+/).filter(Boolean);
  if(!words.length){lines.push('');continue;}
  for(let word of words){
   if(current&&current.length+1+word.length<=width){current+=' '+word;continue;}
   if(current){lines.push(current);current='';}
   while(word.length>width){lines.push(word.slice(0,width));word=word.slice(width);}
   current=word;
  }
  if(current)lines.push(current);
 }
 return lines;
}
function pdfObjects(){
 const objects=[];
 return {reserve(){objects.push(null);return objects.length;},add(value){objects.push(Buffer.isBuffer(value)?value:Buffer.from(value,'ascii'));return objects.length;},set(id,value){objects[id-1]=Buffer.isBuffer(value)?value:Buffer.from(value,'ascii');},stream(bytes){const raw=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes,'ascii');const data=deflateSync(raw);return this.add(Buffer.concat([Buffer.from(`<< /Length ${data.length} /Filter /FlateDecode >>\nstream\n`),data,Buffer.from('\nendstream')]));},finish(root){let size=0;const parts=[],offsets=[0];const add=b=>{parts.push(b);size+=b.length;};add(Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n','latin1'));for(const [i,obj] of objects.entries()){if(!obj)throw new Error('PDF object missing');offsets.push(size);add(Buffer.from(`${i+1} 0 obj\n`));add(obj);add(Buffer.from('\nendobj\n'));}const xref=size;add(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${offsets.length} /Root ${root} 0 R >>\nstartxref\n${xref}\n%%EOF\n`));return Buffer.concat(parts);}};
}
export function buildQuoteMailPdf(doc){
 const {t}=doc,pages=[],codes=new Map();let page,y;
 const encode=value=>Array.from(clean(value)).map(ch=>{
  const cp=ch.codePointAt(0);if(cp>=32&&cp<=126)return cp.toString(16).padStart(2,'0');
  if(!glyphs.has(ch))throw new HttpError(422,'QUOTE_MAIL_PDF_UNSUPPORTED_CHAR');
  if(!codes.has(ch)){if(codes.size>=128)throw new HttpError(422,'QUOTE_MAIL_PDF_UNSUPPORTED_CHAR');codes.set(ch,128+codes.size);}
  return codes.get(ch).toString(16).padStart(2,'0');
 }).join('');
 const text=(value,x,baseline,size=9.2,bold=false,color=ink)=>page.push(`BT /${bold?'F2':'F1'} ${size} Tf ${color} rg 1 0 0 1 ${x} ${baseline} Tm <${encode(value)}> Tj ET`);
 const box=(x,bottom,w,h,color)=>page.push(`${color} rg ${x} ${bottom} ${w} ${h} re f`);
 const line=(x1,y1,x2,y2)=>page.push(`0.80 0.85 0.89 RG 0.5 w ${x1} ${y1} m ${x2} ${y2} l S`);
 const right=(value,x,baseline,size=9.2,bold=false,color=ink)=>text(value,x-Array.from(clean(value)).length*size*0.6,baseline,size,bold,color);
 const newPage=()=>{page=[];pages.push(page);if(pages.length>400)throw new HttpError(422,'QUOTE_MAIL_DOCUMENT_TOO_LARGE');box(35,754,525,54,navy);text(t.quote,48,786,17,true,white);const header=wrap(doc.number,73);if(header.length>2)throw new HttpError(422,'QUOTE_MAIL_DOCUMENT_INVALID');header.forEach((v,i)=>text(v,48,770-i*10,9,false,white));line(35,45,560,45);text(`${t.page} ${pages.length}`,35,29,8,false,muted);y=735;};
 const ensure=h=>{if(y-h<60)newPage();};
 const heading=title=>{ensure(32);box(35,y-18,525,18,pale);text(title,43,y-12,10,true,blue);y-=30;};
 const paragraph=(value,{size=9.2,bold=false,x=43,width=509,color=ink}={})=>{for(const part of wrap(value,Math.floor(width/(size*0.6)))){ensure(13);text(part,x,y,size,bold,color);y-=13;}};
 const fields=rows=>{for(const [label,value] of rows){if(!value)continue;const parts=wrap(value,Math.floor(365/(9.2*0.6)));for(const [i,part] of parts.entries()){ensure(13);if(!i)text(label+':',43,y,8.5,true,muted);text(part,187,y,9.2);y-=13;}}y-=8;};
 newPage();paragraph(doc.company,{size:12,bold:true});y-=5;fields(doc.meta);heading(t.seller);fields(doc.sellerFields);heading(t.buyer);fields(doc.buyerFields);heading(t.terms);fields(doc.terms);
 const widths=[24,102,150,48,98,103],headers=[t.line,t.part,t.desc,t.quantity,t.price,t.total];
 const tableHeader=()=>{ensure(50);box(35,y-26,525,26,navy);let x=35;headers.forEach((label,i)=>{const ls=wrap(label,Math.floor((widths[i]-8)/(8*0.6)));ls.forEach((v,j)=>text(v,x+4,y-10-j*9,8,true,white));x+=widths[i];});y-=26;};
 heading(t.items);tableHeader();
 const rowSize=8.2;
 for(const [index,row] of doc.rows.entries()){
  const cells=row.map((v,i)=>wrap(v,Math.floor((widths[i]-8)/(rowSize*0.6))));const count=Math.max(...cells.map(c=>c.length));
  // 500 karakter açıklaması veya uzun sayı bile kesilmeden sayfalara bölünür.
  let offset=0;while(offset<count){if(y-22<60){newPage();heading(t.items+' / '+t.continued);tableHeader();}const n=Math.min(count-offset,Math.max(1,Math.floor((y-60-8)/11)));const h=n*11+8;if(index%2===0)box(35,y-h,525,h,pale);let x=35;
   for(const [col,lines] of cells.entries()){lines.slice(offset,offset+n).forEach((v,i)=>text(v,x+4,y-12-i*11,rowSize,false,ink));x+=widths[col];}line(35,y-h,560,y-h);y-=h;offset+=n;if(offset<count){newPage();heading(t.items+' / '+t.continued);tableHeader();}}
 }
 y-=14;ensure(84);for(const [i,[label,value]] of doc.totals.entries()){const bold=i===doc.totals.length-1;box(35,y-22,525,22,bold?navy:pale);text(label,43,y-15,10,bold,bold?white:ink);right(value,550,y-15,10,bold,bold?white:ink);y-=23;}y-=10;
 if(doc.notes){heading(t.notes);paragraph(doc.notes);y-=8;}
 ensure(86);heading(t.senderSign);paragraph(doc.sellerName||doc.company,{bold:true});y-=24;heading(t.customerSign);y-=24;
 // ToUnicode ile arama/kopyalama doğru; standart PDF fontlarına özel Latin harfleri atanır.
 const differences=Array.from(codes).map(([ch])=>'/'+glyphs.get(ch)).join(' ');
 const mappings=[...Array.from({length:95},(_,i)=>[i+32,i+32]),...Array.from(codes,([ch,code])=>[code,ch.codePointAt(0)])];
 const cmap=['/CIDInit /ProcSet findresource begin','12 dict begin','begincmap','/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def','/CMapName /QuoteUnicode def','/CMapType 2 def','1 begincodespacerange','<00> <FF>','endcodespacerange'];
 for(let i=0;i<mappings.length;i+=100){const chunk=mappings.slice(i,i+100);cmap.push(`${chunk.length} beginbfchar`,...chunk.map(([code,cp])=>`<${code.toString(16).padStart(2,'0')}> <${cp.toString(16).padStart(4,'0')}>`),'endbfchar');}cmap.push('endcmap','CMapName currentdict /CMap defineresource pop','end','end');
 const pdf=pdfObjects(),root=pdf.reserve(),pageTree=pdf.reserve(),unicode=pdf.stream(cmap.join('\n'));
 const encoding=`<< /Type /Encoding /BaseEncoding /WinAnsiEncoding${differences?' /Differences [128 '+differences+']':''} >>`;
 const font=pdf.add(`<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding ${encoding} /ToUnicode ${unicode} 0 R >>`),bold=pdf.add(`<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding ${encoding} /ToUnicode ${unicode} 0 R >>`);
 const children=pages.map(commands=>{const stream=pdf.stream(commands.join('\n'));return pdf.add(`<< /Type /Page /Parent ${pageTree} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${stream} 0 R >>`);});
 pdf.set(pageTree,`<< /Type /Pages /Kids [${children.map(id=>id+' 0 R').join(' ')}] /Count ${children.length} >>`);pdf.set(root,`<< /Type /Catalog /Pages ${pageTree} 0 R >>`);const bytes=pdf.finish(root);if(bytes.length>5*1024*1024)throw new HttpError(422,'QUOTE_MAIL_DOCUMENT_TOO_LARGE');return bytes;
}
