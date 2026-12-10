// PDF balonlama (K-091): balonlu PDF üretimi (pdf-lib). pdf.js'e bağlı değildir: sayfa görünümleri (pdf.js viewport, scale 1) parametre olarak gelir.
import { PDFDocument,StandardFonts,rgb,degrees } from 'pdf-lib';
// Balon yarıçapı: sayfa görünüm genişliğinin oranı (ekranda ve indirilen PDF'te aynı).
export const BALLOON_RADIUS=0.011;

// Standart PDF yazı tipi (WinAnsi) ğ, Ğ, ş, Ş, ı, İ harflerini yazamaz: en yakın harfe çevrilir; diğer yazılamayan karakterler '?' olur.
const TR={'ğ':'g','Ğ':'G','ş':'s','Ş':'S','ı':'i','İ':'I','−':'-','–':'-','—':'-','⌀':'Ø'};
export const winAnsi=text=>[...String(text??'')].map(c=>TR[c]??c).map(c=>{const n=c.codePointAt(0);return (n>=32&&n<=126)||(n>=160&&n<=255)?c:'?';}).join('');

// Görünüm oranı (0–1) → PDF kullanıcı uzayı noktası (döndürülmüş sayfa dahil; pdf.js görünümü).
const toPdf=(view,x,y)=>view.convertToPdfPoint(x*view.width,y*view.height);

// Balonlu PDF: asıl sayfalara balon (daire, numara) ve ölçü yazısına çizgi; isteğe bağlı sonuna balon tablosu. Sonuç Uint8Array.
// balloons: [{balloon_no, description, kind, nominal, lower_limit, upper_limit, unit, instrument, is_key, position:{page,x,y,anchor_x,anchor_y}}]
// views: views[i] = (i+1). sayfanın pdf.js görünümü (getViewport({scale:1})).
export async function buildBalloonedPdf(bytes,views,balloons,{title='',table=true}={}) {
 const out=await PDFDocument.load(bytes,{ignoreEncryption:false,updateMetadata:false});
 const font=await out.embedFont(StandardFonts.HelveticaBold), regular=await out.embedFont(StandardFonts.Helvetica);
 const pages=out.getPages(), red=rgb(0.75,0.07,0.07), white=rgb(1,1,1);
 for(const b of balloons) {
  if(!b.position||b.position.page>pages.length) continue;
  const page=pages[b.position.page-1], view=views[b.position.page-1];
  const [cx,cy]=toPdf(view,b.position.x,b.position.y), [ax,ay]=toPdf(view,b.position.anchor_x,b.position.anchor_y);
  const r=BALLOON_RADIUS*view.width, dx=ax-cx, dy=ay-cy, length=Math.hypot(dx,dy);
  // Çizgi balonun kenarından ölçü yazısına (balon yazının üstündeyse çizilmez).
  if(length>r*1.2) page.drawLine({start:{x:cx+dx/length*r,y:cy+dy/length*r},end:{x:ax,y:ay},thickness:Math.max(0.5,r*0.08),color:red});
  page.drawCircle({x:cx,y:cy,size:r,borderColor:red,borderWidth:Math.max(0.6,r*0.12),color:white});
  const label=winAnsi(b.balloon_no), size=Math.min(r*1.05,(2*r*0.85)/Math.max(1,font.widthOfTextAtSize(label,1)));
  const w=font.widthOfTextAtSize(label,size), rotation=page.getRotation().angle%360, rad=rotation*Math.PI/180;
  // Döndürülmüş sayfada numara okunur kalsın: yazı sayfa dönüşü kadar çevrilir, merkez korunur.
  const ox=-w/2, oy=-size*0.35, x=cx+ox*Math.cos(rad)-oy*Math.sin(rad), y=cy+ox*Math.sin(rad)+oy*Math.cos(rad);
  page.drawText(label,{x,y,size,font,color:red,rotate:degrees(rotation)});
 }
 if(table&&balloons.length) {
  // Balon tablosu (A4 dikey): no, tanım, nominal, alt, üst, birim, ölçü aleti, kritik.
  const columns=[['No',34],['Tanim',162],['Nominal',58],['Alt',58],['Ust',58],['Birim',34],['Olcu aleti',82],['Kritik',36]];
  let page=null,y=0;
  const header=()=>{page=out.addPage([595.28,841.89]);y=800;page.drawText(winAnsi('Balon listesi'+(title?' — '+title:'')),{x:36,y,size:12,font});y-=22;
   let x=36;for(const [name,w] of columns){page.drawText(name,{x,y,size:8,font});x+=w;}y-=4;page.drawLine({start:{x:36,y},end:{x:559,y},thickness:0.5});y-=12;};
  header();
  const fit=(text,w,size)=>{let s=winAnsi(text);while(s&&regular.widthOfTextAtSize(s,size)>w-4) s=s.slice(0,-1);return s;};
  for(const b of balloons) {
   if(y<40) header();
   const cells=[b.balloon_no,b.description??'',b.kind==='variable'?(b.nominal??''):'Uygun/degil',b.kind==='variable'?(b.lower_limit??''):'',b.kind==='variable'?(b.upper_limit??''):'',
    b.unit??'',b.instrument??'',b.is_key?'Evet':''];
   // Sayı sütunlarında ondalık virgül; tanım olduğu gibi.
   let x=36;cells.forEach((c,i)=>{page.drawText(fit([2,3,4].includes(i)?String(c).replace('.',','):String(c),columns[i][1],8),{x,y,size:8,font:i===0?font:regular});x+=columns[i][1];});
   y-=13;
  }
 }
 return out.save();
}


/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — balonlu PDF üretimi (K-091). Asıl sayfalara balon ve çizgi, isteğe bağlı sonuna balon tablosu.
 * Koordinatlar görünüm oranından (0–1) pdf.js görünümüyle PDF kullanıcı uzayına çevrilir (döndürülmüş sayfa dahil). Tarayıcıda çalışır; sunucuya bir şey gitmez.
 */
