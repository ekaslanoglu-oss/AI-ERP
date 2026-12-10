// PDF otomatik balonlama (K-091): vektör PDF'teki yazılardan ölçü adaylarını bulur. Saf fonksiyonlar (ağ, DOM ve pdf.js yok):
// girdi pdf.js getTextContent() öğeleri (str, transform, width) ve sayfa görünümüne çeviren fonksiyon; çıktı normalize (0–1) kutulu adaylar.
// Resim tarayıcıdan çıkmaz; bu dosya yalnız metin ve koordinatla çalışır.

// Sayı metni: virgül/nokta ondalık → nokta; eksi işaretleri birleştirilir.
const clean=value=>String(value??'').replace(/[−–‒]/g,'-').replace(/[⌀ø]/g,'Ø').replace(/\s+/g,' ').trim();
const num=value=>{const text=String(value).replace(',','.');return /^[-+]?\d+(\.\d+)?$/.test(text)?text.replace(/^\+/,'').replace(/^(-?)0+(?=\d)/,'$1'):null;};

// Kesin ondalık toplama (4 hane): nominal ± sapma, kayan nokta hatası olmadan.
const SCALE=10000n;
function units(text) {const negative=text.startsWith('-'),[w,f='']=text.replace('-','').split('.');if(f.length>4) return null;const v=BigInt(w)*SCALE+BigInt((f+'0000').slice(0,4));return negative?-v:v;}
function fromUnits(v) {const n=v<0n,a=n?-v:v,f=String(a%SCALE).padStart(4,'0').replace(/0+$/,'');return (n?'-':'')+(a/SCALE)+(f?'.'+f:'');}
const add=(a,b)=>{const x=units(a),y=units(b);return x===null||y===null?null:fromUnits(x+y);};

// Ölçü dilbilgisi: [adet X] [ön ek] sayı [xadım] [°] [tolerans]. Tolerans: ±a, +a/-b, +a -b, 0/-b, geçme (H7, g6).
const NUMBER='\\d+(?:[.,]\\d+)?';
const DIMENSION=new RegExp('^(?:(\\d+)\\s*[xX×]\\s*)?(Ø|SR|R|M|□|Ra|Rz)?\\s*('+NUMBER+')(?:\\s*[xX×]\\s*('+NUMBER+'))?\\s*(°)?\\s*'
 +'(?:(±|\\+/-)\\s*('+NUMBER+')|([+-]?'+NUMBER+')\\s*[/ ]?\\s*([+-]'+NUMBER+')|([A-Za-z]{1,2}\\d{1,2}))?\\s*(mm|°)?$');
const PREFIX={'Ø':'Çap','R':'Radyüs','SR':'Küresel radyüs','M':'Diş','□':'Kare','Ra':'Yüzey pürüzlülüğü','Rz':'Yüzey pürüzlülüğü'};

// Tek ifadeyi ölçüye çevirir; ölçü değilse null. warnings: kalitecinin bakması gerekenler (tolerans yok, geçme toleransı).
export function parseDimension(text) {
 const source=clean(text);
 if(!source||source.length>40) return null;
 // Tarih (2026-11-27, 27.11.2026) ve ölçek (1:1) ölçü değildir.
 if(/^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[./]\d{1,2}[./]\d{2,4}$|:/.test(source)) return null;
 // Pah: 0,5 x 45° (adet önekiyle de).
 const chamfer=source.match(new RegExp('^(?:(\\d+)\\s*[xX×]\\s*)?('+NUMBER+')\\s*[xX×]\\s*('+NUMBER+')\\s*°$'));
 if(chamfer) {
  const size=num(chamfer[2]);
  return size===null?null:{value:{balloon_no:'',description:'Pah '+source,kind:'variable',nominal:size,lower_limit:null,upper_limit:null,unit:'mm',instrument:null,is_key:false},
   warnings:['Pah toleransı yazılmamış: alt ve üst sınırı girin (açı ayrı balon olabilir).'],plain:false};
 }
 const m=source.match(DIMENSION);
 if(!m) return null;
 const [,count,prefix,rawNominal,pitch,degree,plusMinus,pmValue,devA,devB,fit,suffix]=m;
 const nominal=num(rawNominal);
 if(nominal===null) return null;
 const angle=degree==='°'||suffix==='°', warnings=[];
 // Önek, tolerans, açı, adet veya ondalık yoksa yalın tam sayı ölçü sayılmaz (pafta bölgesi, sayfa no, not numarası olabilir); kullanıcı tıklayarak ekler.
 const plain=!prefix&&!plusMinus&&!devA&&!fit&&!angle&&!count&&!/[.,]/.test(rawNominal);
 if(plain&&Number(nominal)<10) return null;
 const value={balloon_no:'',description:null,kind:'variable',nominal,lower_limit:null,upper_limit:null,unit:angle?'°':'mm',instrument:null,is_key:false};
 // Sapma çifti işaretli olmalı (+a/-b, 0/-b); işaretsiz iki sayı (ör. 100 50) tolerans sayılmaz.
 if(devA!==undefined&&!/^[+-]/.test(devA)&&Number(num(devA))!==0) return null;
 const name=(prefix&&PREFIX[prefix])??(angle?'Açı':'Ölçü');
 value.description=name+' '+source;
 if(prefix==='M') {
  // Diş: mastarla uygun / uygun değil.
  value.kind='attribute';value.nominal=null;value.unit=null;value.description='Diş '+source+' (mastar)';
  return {value,warnings,plain:false};
 }
 if(prefix==='Ra'||prefix==='Rz') {
  // Pürüzlülük üst sınırdır: 0 … değer.
  value.unit='µm';value.lower_limit='0';value.upper_limit=nominal;
  return {value,warnings,plain:false};
 }
 if(pitch) return null;
 if(plusMinus) {const d=num(pmValue);value.lower_limit=add(nominal,'-'+d);value.upper_limit=add(nominal,d);}
 else if(devA!==undefined&&devB!==undefined) {
  const a=num(devA),b=num(devB);
  if(a===null||b===null) return null;
  const [hi,lo]=Number(a)>=Number(b)?[a,b]:[b,a];
  value.lower_limit=add(nominal,lo);value.upper_limit=add(nominal,hi);
 }
 else if(fit) warnings.push('Geçme toleransı '+fit+': alt ve üst sınırı tablodan girin.');
 else warnings.push('Tolerans yazılmamış (genel tolerans?): alt ve üst sınırı girin.');
 if(value.lower_limit===null&&(plusMinus||devA!==undefined)) warnings.push('Tolerans en çok 4 ondalık hane olabilir.');
 return {value,warnings,plain};
}

// pdf.js öğesi → baz çizgisi geometrisi (kullanıcı uzayında): başlangıç, yön, yazı boyu, genişlik.
function geometry(item) {
 const [a,b,,,e,f]=item.transform, size=Math.hypot(a,b)||Math.abs(item.height)||1;
 return {str:clean(item.str),x:e,y:f,ux:a/size,uy:b/size,size,width:item.width||0};
}
// Öğeleri aynı satır ve yakın aralıkla ifadelere birleştirir; küçük yığılmış toleransları (üst/alt sapma) yanındaki ölçüye ekler.
export function phrases(items) {
 const tokens=items.map(geometry).filter(t=>t.str&&t.size>0);
 const along=t=>t.x*t.ux+t.y*t.uy, across=t=>-t.x*t.uy+t.y*t.ux;
 const sameDir=(a,b)=>Math.abs(a.ux-b.ux)<0.03&&Math.abs(a.uy-b.uy)<0.03;
 const sorted=[...tokens].sort((a,b)=>(Math.round(Math.atan2(a.uy,a.ux)*100)-Math.round(Math.atan2(b.uy,b.ux)*100))||(across(b)-across(a))||(along(a)-along(b)));
 const result=[];
 for(const t of sorted) {
  const last=result.at(-1);
  const close=last&&sameDir(last,t)&&Math.abs(across(last)-across(t))<0.35*last.size&&Math.abs(t.size/last.size-1)<0.3
   &&along(t)-(along(last)+last.width)<0.8*last.size&&along(t)-(along(last)+last.width)>-0.5*last.size;
  if(close) {const gap=along(t)-(along(last)+last.width);last.str=(last.str+(gap>0.15*last.size?' ':'')+t.str).trim();last.width=along(t)+t.width-along(last);}
  else result.push({...t,parts:[]});
 }
 // Yığılmış tolerans: ölçüden küçük, işaretli/sıfır sayı, ölçünün hemen sağında ve baz çizgisine yakın.
 const small=result.filter(p=>/^[+\-±]?\d+([.,]\d+)?$/.test(p.str)&&/^[+\-±]|^0([.,]0+)?$/.test(p.str));
 const used=new Set();
 for(const p of result) {
  if(used.has(p)||!/\d/.test(p.str)) continue;
  const end=along(p)+p.width;
  const near=small.filter(s=>s!==p&&!used.has(s)&&sameDir(s,p)&&s.size<0.85*p.size&&along(s)-end>-0.2*p.size&&along(s)-end<1.2*p.size
   &&across(s)-across(p)>-0.7*p.size&&across(s)-across(p)<1.1*p.size);
  if(!near.length||near.length>2) continue;
  const devs=near.map(s=>s.str.replace(',','.'));
  p.str=p.str+' '+(near.length===1?(devs[0].startsWith('±')?devs[0]:devs[0]+'/0'):devs.join('/'));
  p.width=Math.max(p.width,...near.map(s=>along(s)+s.width-along(p)));
  for(const s of near) used.add(s);
 }
 return result.filter(p=>!used.has(p));
}

// Sayfadaki ölçü adayları. toView: kullanıcı uzayı [x,y] → görünüm [x,y] (pdf.js viewport.convertToViewportPoint); width/height: görünüm boyutu.
// Kenar payındaki kısa yazılar (pafta bölge harf/rakamları) atılır. Kutular 0–1 arasında, görünüm koordinatında (sol üst köşe başlangıç).
export function detectDimensions(items,{toView,width,height,margin=0.04}) {
 const out=[];
 for(const p of phrases(items)) {
  const corners=[[p.x,p.y],[p.x+p.ux*p.width,p.y+p.uy*p.width],[p.x-p.uy*p.size,p.y+p.ux*p.size],[p.x+p.ux*p.width-p.uy*p.size,p.y+p.uy*p.width+p.ux*p.size]].map(toView);
  const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1]);
  const box={x:Math.min(...xs)/width,y:Math.min(...ys)/height,w:(Math.max(...xs)-Math.min(...xs))/width,h:(Math.max(...ys)-Math.min(...ys))/height};
  const edge=box.x<margin||box.y<margin||box.x+box.w>1-margin||box.y+box.h>1-margin;
  if(edge&&p.str.length<=3) continue;
  const parsed=parseDimension(p.str);
  if(!parsed) continue;
  out.push({text:p.str,box,value:parsed.value,warnings:parsed.warnings});
 }
 return out;
}

// Okuma sırası: yukarıdan aşağı bantlar (sayfa yüksekliğinin %6'sı), bant içinde soldan sağa.
export function readingOrder(list,band=0.06) {
 return [...list].sort((a,b)=>(a.page-b.page)||(Math.floor((a.box.y+a.box.h/2)/band)-Math.floor((b.box.y+b.box.h/2)/band))||(a.box.x-b.box.x));
}
// Balon çizgisinin ucu: ölçü yazısının sağ üst köşesi (çizgi yazının üstünden geçmez).
export const anchorOf=box=>({x:Math.min(1,box.x+box.w),y:Math.max(0,box.y+box.h*0.15)});
// Balonun yeri: kutunun sağ üst köşesinin biraz dışında (normalize). r: balon yarıçapı (normalize genişlik).
export const balloonSpot=(box,r=0.012)=>({x:Math.min(0.99,box.x+box.w+r*2),y:Math.max(0.01,box.y-r*1.2)});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — PDF otomatik balonlama yardımcıları (K-091). pdf.js'in tarayıcıda çıkardığı yazı öğelerinden ölçü adayları:
 * satır birleştirme, yığılmış üst/alt sapma, ölçü dilbilgisi (Ø, R, SR, M, Ra, açı, adet X, ±, +a/-b, geçme), kenar payı (pafta bölgeleri) ve okuma
 * sırası. Yalın küçük tam sayılar, kelime içeren yazılar (antet, notlar, tarih, ölçek) ölçü sayılmaz. Öneri kesin değildir: kaliteci her balonu kontrol eder.
 */
