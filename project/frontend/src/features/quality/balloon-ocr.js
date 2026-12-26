// Taranmış resimden ölçü okuma (K-143): yazısı olmayan PDF sayfası tarayıcıda resim olarak okunur (Tesseract). Resim hiçbir sunucuya gitmez.
// Okuma kesin değildir (±, Ø, ondalık nokta yanlış okunabilir): her satır kalite tarafından onaylanmadan listeye aktarılmaz (balloon-pdf.page.jsx).
import { parseDimension } from './balloon-detect.js';

// Sayfada görünmez yazı var mı: tarayıcı programının resmin üstüne eklediği kendi okuması. Güvenilmez; onaysız geçmemesi için sayfa resimden okunur.
const SET_TEXT_RENDERING_MODE=38;// pdf.js OPS.setTextRenderingMode
export const hasHiddenText=({fnArray,argsArray})=>fnArray.some((fn,i)=>fn===SET_TEXT_RENDERING_MODE&&Number(argsArray[i]?.[0])===3);
// Sayfada seçilebilir yazı yoksa (taranmış ya da yazıları çizgiye çevrilmiş PDF) resimden okunur.
export const needsOcr=items=>items.filter(item=>item.str?.trim()).length<5;

const COUNT='^((?:\\d+\\s*[xX×]\\s*)?)', VALUE='\\d+(?:\\.\\d+)?';
const RULES=[
 // Ø işareti: $, £, P, ? (baştaki) ve @, ©, O, Q, G, B, ondalık olmayan baştaki 0.
 [new RegExp(COUNT+'[$£P?](?=\\s?\\d)'),'$1Ø'],[/^M[éè]/,'M6'],
 [/[|_~`'‘’"“”<>]/g,''],[/,/g,'.'],[/\s+/g,' '],[/^[^\dØ@©⌀øA-Za-z+±-]+/,''],
 // ± işareti: £, $, +£, +/- ve iki ölçü arasındaki tek "+".
 [/\+?\s?[£$]\s?(?=\d)/g,' ±'],[/\s?±\s?/g,' ±'],
 [/[@©⌀ø]/g,'Ø'],[new RegExp(COUNT+'[OQGB](?=\\d)'),'$1Ø'],[new RegExp(COUNT+'0(?=[1-9])'),'$1Ø'],
 [/^R[oO](?=\.\d)/,'R0'],[/^(M\d+(?:\.\d+)?)X/,'$1x'],
 // Rakam arasındaki iki nokta: yalnız tolerans ya da pah izliyorsa ondalıktır (ölçek 1:1 değişmez).
 [/^(\D{0,2}\d+):(\d+)(?=\s?(?:[±xX+]|[12]?0\.))/,'$1.$2'],
 // Tolerans sıfırının noktası okunmamış: "±0 1" → "±0.1".
 [/±0 (\d+)$/,'±0.$1'],
 [new RegExp('^(.*\\d°?) ?\\+ ?(\\d+(?:\\.\\d+)?)$'),'$1 ±$2'],
 // ± hiç okunmamış ya da 1 / 2 sanılmış: "41.7 0.1", "41.7 10.1", "120 20.1".
 [new RegExp('^(.*\\d°?) [12]?(0\\.\\d+)$'),'$1 ±$2'],
 [/±0(\d+)$/,'±0.$1'],
 // Açıda tolerans işareti: "60° =1", "60° x1".
 [new RegExp('^('+VALUE+'°) ?[=*xX] ?('+VALUE+')$'),'$1 ±$2'],
 [/\s+/g,' '],
];
// Sık görülen okuma hatalarını düzeltir. Sonuç yine tahmindir.
export const repairText=text=>RULES.reduce((s,[from,to])=>s.replace(from,to).trim(),String(text??''));

// Tesseract TSV çıktısı → satırlar: yazı, en düşük güven (0–100), kutu (piksel).
export function linesFromTsv(tsv) {
 const lines=new Map();
 for(const raw of String(tsv??'').split(/\r?\n/)) {
  const c=raw.split('\t');
  if(c.length<12||c[0]!=='5'||!c[11].trim()) continue;
  const key=c.slice(1,5).join(), [x,y,w,h,conf]=c.slice(6,11).map(Number), line=lines.get(key);
  if(!line) lines.set(key,{text:c[11],conf,x,y,r:x+w,b:y+h});
  else {line.text+=' '+c[11];line.conf=Math.min(line.conf,conf);line.x=Math.min(line.x,x);line.y=Math.min(line.y,y);line.r=Math.max(line.r,x+w);line.b=Math.max(line.b,y+h);}
 }
 return [...lines.values()];
}
// Okunan satırlar → balon adayları (balloon-detect.js ile aynı biçim). width/height: dik sayfanın pikseli; rotated: sayfa saat yönünde 90° çevrilip okundu (dikey yazılar).
export function ocrCandidates(lines,{width,height,rotated=false,margin=0.02}) {
 const out=[];
 for(const line of lines) {
  const text=repairText(line.text), parsed=parseDimension(text);
  if(!parsed||(parsed.plain&&line.conf<70)) continue;
  const w=line.r-line.x, h=line.b-line.y;
  // Tek harf yüksekliğinden dar kutu ya da çok yüksek kutu çizgi kalıntısıdır.
  if(w<8||h<8||w<h*0.6) continue;
  const px=rotated?{x:line.y,y:height-line.r,w:h,h:w}:{x:line.x,y:line.y,w,h};
  const box={x:px.x/width,y:px.y/height,w:px.w/width,h:px.h/height};
  if(box.x<margin||box.y<margin||box.x+box.w>1-margin||box.y+box.h>1-margin) continue;
  out.push({text,box,value:parsed.value,warnings:parsed.warnings,rotated,px,conf:line.conf});
 }
 return out;
}
const overlaps=(a,b)=>Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y);
// İki okumadan (yatay, dikey) aynı yere düşenlerin güveni yüksek olanı kalır.
export const mergeCandidates=list=>[...list].sort((a,b)=>b.conf-a.conf).reduce((kept,c)=>kept.some(k=>overlaps(k.box,c.box))?kept:[...kept,c],[]);

// RGBA → gri. Gürültü: açık bölgelerde komşu piksellerden ortalama sapma.
export function toGray(rgba) {const g=new Uint8Array(rgba.length/4);for(let i=0,j=0;i<g.length;i++,j+=4) g[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;return g;}
export function noiseLevel(gray) {let sum=0,n=0;for(let i=1;i<gray.length-1;i+=7) {const p=gray[i],a=gray[i-1],b=gray[i+1];if(p>120&&a>120&&b>120){sum+=Math.abs(2*p-a-b)/2;n++;}}return n?sum/n:0;}
// 3×3 ortanca: kirli taramada benekleri siler (yazı okuma, benekli resimde dakikalarca sürebilir).
export function median3(gray,width,height) {
 const out=gray.slice(), v=new Uint8Array(9);
 for(let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) {
  const i=y*width+x;let n=0;
  for(let j=i-width;j<=i+width;j+=width) for(let k=-1;k<2;k++) {const p=gray[j+k];let m=n++;while(m>0&&v[m-1]>p){v[m]=v[m-1];m--;}v[m]=p;}
  out[i]=v[4];
 }
 return out;
}
export const NOISY=14;

const DPI=300, MAX_SIDE=7000, TIMEOUT=90000;
let engine=null;
// Okuma motoru ilk kullanımda yüklenir; dosyalar uygulamayla gelir (vite.config.js ocrFiles, /ocr/).
async function getEngine() {
 engine??=import('tesseract.js').then(async module=>{
  const createWorker=module.createWorker??module.default.createWorker, base=location.origin+'/ocr/';
  const worker=await createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-simd-lstm.wasm.js',langPath:base.slice(0,-1),workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}});
  await worker.setParameters({tessedit_pageseg_mode:'11',user_defined_dpi:String(DPI)});
  return worker;
 }).catch(error=>{engine=null;throw error instanceof Error?error:new Error(String(error));});
 return engine;
}
export async function closeOcr() {const current=engine;engine=null;try{await (await current)?.terminate();}catch{/* motor zaten kapalı */}}
async function read(canvas) {
 const worker=await getEngine();let timer;
 try {
  const {data}=await Promise.race([worker.recognize(canvas,{},{tsv:true,text:false}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tarama çok kirli, okuma yarıda kesildi. Balonları tıklayarak koyun.')),TIMEOUT);})]);
  return linesFromTsv(data.tsv);
 } catch(error){await closeOcr();throw error instanceof Error?error:new Error(String(error));}
 finally{clearTimeout(timer);}
}
const makeCanvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
// Adayın resimdeki yeri (okunduğu yönde, büyütülmüş): kullanıcı okunanla karşılaştırır.
function cropOf(page,{px,rotated}) {
 const pad=Math.round(Math.min(px.w,px.h)*0.7), x=Math.max(0,px.x-pad), y=Math.max(0,px.y-pad), w=Math.min(page.width-x,px.w+2*pad), h=Math.min(page.height-y,px.h+2*pad);
 const [cw,ch]=rotated?[h,w]:[w,h], scale=Math.min(3,64/ch,330/cw), canvas=makeCanvas(Math.max(1,Math.round(cw*scale)),Math.max(1,Math.round(ch*scale))), g=canvas.getContext('2d');
 g.scale(scale,scale);if(rotated){g.translate(h,0);g.rotate(Math.PI/2);}
 g.drawImage(page,x,y,w,h,0,0,w,h);
 return canvas.toDataURL('image/png');
}
// pdf.js sayfasını resme çevirip yatay ve dikey yazıları okur. Sonuç: adaylar (crop: karşılaştırma resmi).
export async function readPage(page) {
 const base=page.getViewport({scale:1}), scale=Math.min(DPI/72,MAX_SIDE/Math.max(base.width,base.height)), viewport=page.getViewport({scale});
 const canvas=makeCanvas(Math.floor(viewport.width),Math.floor(viewport.height)), g=canvas.getContext('2d',{willReadFrequently:true}), {width,height}=canvas;
 g.fillStyle='#fff';g.fillRect(0,0,width,height);
 await page.render({canvas,canvasContext:g,viewport}).promise;
 const image=g.getImageData(0,0,width,height), gray=toGray(image.data);
 if(noiseLevel(gray)>NOISY) {const clean=median3(gray,width,height);for(let i=0,j=0;i<clean.length;i++,j+=4) image.data[j]=image.data[j+1]=image.data[j+2]=clean[i];g.putImageData(image,0,0);}
 const turned=makeCanvas(height,width), t=turned.getContext('2d');
 t.translate(height,0);t.rotate(Math.PI/2);t.drawImage(canvas,0,0);
 const flat=ocrCandidates(await read(canvas),{width,height}), upright=ocrCandidates(await read(turned),{width,height,rotated:true});
 return mergeCandidates([...flat,...upright]).map(c=>({...c,crop:cropOf(canvas,c)}));
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — taranmış teknik resimden ölçü okuma (K-143). Saf kısım (repairText, linesFromTsv, ocrCandidates, median3) testlidir;
 * tarayıcı kısmı sayfayı 300 dpi çizer, kirliyse temizler, yatay ve 90° çevrilmiş hâlini Tesseract ile okur. Her şey tarayıcıda kalır (Q08).
 */
