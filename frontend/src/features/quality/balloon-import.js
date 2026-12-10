// Balon listesi (K-090): Excel'den kopyalanan hücrelerin (sekme ayrılmış metin) ayrıştırılması. Yalnız tarayıcıda çalışır; dosya yüklenmez.
// Kurallar backend'deki satır doğrulamasıyla aynıdır (quality/control-plans.js); sunucu yine de her satırı ayrıca doğrular.

// Eşlenebilecek alanlar ve ekrandaki adları.
export const IMPORT_FIELDS=Object.freeze({
 skip:'Kullanma',balloon_no:'Balon no',description:'Tanım',nominal:'Nominal',lower_limit:'Alt sınır',upper_limit:'Üst sınır',
 minus_tol:'Alt sapma (−)',plus_tol:'Üst sapma (+)',tolerance:'Tolerans (metin: ±0,05 / +0,1/−0,05)',unit:'Birim',instrument:'Ölçü aleti',is_key:'Kritik',
});
export const MAX_BALLOONS=500;

// Excel panosu: satırlar \n (veya \r\n), hücreler sekme; tırnaklı hücre sekme / satır sonu ve "" içerebilir.
export function parseClipboard(text) {
 const rows=[];let row=[],cell='',quoted=false;
 const source=String(text??'').replace(/\r\n?/g,'\n');
 for(let i=0;i<source.length;i++) {
  const char=source[i];
  if(quoted) {
   if(char==='"'&&source[i+1]==='"'){cell+='"';i++;}
   else if(char==='"') quoted=false;
   else cell+=char;
  } else if(char==='"'&&cell==='') quoted=true;
  else if(char==='\t'){row.push(cell);cell='';}
  else if(char==='\n'){row.push(cell);rows.push(row);row=[];cell='';}
  else cell+=char;
 }
 if(cell!==''||row.length) {row.push(cell);rows.push(row);}
 // Tamamen boş satırlar atılır; hücreler kırpılır, hücre içi satır sonu ve denetim karakterleri boşluk olur (sunucu tek satır kabul eder).
 return rows.map(r=>r.map(c=>c.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/ {2,}/g,' ').trim())).filter(r=>r.some(Boolean));
}

// Türkçe küçük harf + aksan sadeleştirme (başlık karşılaştırması için).
const norm=value=>String(value??'').toLocaleLowerCase('tr-TR').replace(/[ıi̇]/g,'i').replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ö/g,'o').replace(/ç/g,'c')
 .replace(/\s+/g,' ').trim();
// Başlık → alan tahmini (sıra önemli: özel olan önce).
const GUESSES=[
 ['instrument',/alet|cihaz|ekipman|instrument|gage|gauge|olcum yontemi|yontem|method/],
 ['unit',/^birim|unit/],
 ['is_key',/kritik|^kc$|key|onemli|ozel karakteristik/],
 ['minus_tol',/alt (tol|sapma)|^-\s*tol|tol\s*-|\(-\)|^-$|lower tol|minus/],
 ['plus_tol',/ust (tol|sapma)|^\+\s*tol|tol\s*\+|\(\+\)|^\+$|upper tol|plus/],
 ['lower_limit',/alt (sinir|limit|deger)|^min|lsl|lower (limit|spec)/],
 ['upper_limit',/ust (sinir|limit|deger)|^max|usl|upper (limit|spec)/],
 ['tolerance',/tolerans|^tol/],
 ['balloon_no',/balon|^no$|^no\.|^sira|^#|item|char(acteristic)? ?no|^kar\.? ?no/],
 ['nominal',/nominal|^olcu$|olcu degeri|^deger|^boyut|dimension|requirement|gereksinim/],
 ['description',/tanim|aciklama|ozellik|karakteristik|olcu adi|description|feature|not/],
];
export function guessField(header) {
 const text=norm(header);
 if(!text) return 'skip';
 for(const [field,pattern] of GUESSES) if(pattern.test(text)) return field;
 return 'skip';
}

// İlk satır başlık mı? Hücrelerinden hiçbiri sayı değil ve en az biri bir alana benziyorsa başlıktır.
export function looksLikeHeader(row) {
 return row.some(cell=>guessField(cell)!=='skip') && !row.some(cell=>numberText(cell)!==null);
}

// Sütun eşlemesi: başlıktan tahmin; başlık yoksa sırayla balon no, tanım, nominal, alt, üst, birim, alet.
export function guessMapping(rows) {
 const width=Math.max(0,...rows.map(r=>r.length));
 const header=rows.length&&looksLikeHeader(rows[0]);
 if(header) {
  const used=new Set();
  return {header:true,mapping:Array.from({length:width},(_,i)=>{const field=guessField(rows[0][i]);if(field==='skip'||used.has(field)) return 'skip';used.add(field);return field;})};
 }
 const order=['balloon_no','description','nominal','lower_limit','upper_limit','unit','instrument'];
 return {header:false,mapping:Array.from({length:width},(_,i)=>order[i]??'skip')};
}

// Ondalık sayı metni → '12.3456' (nokta; en çok 4 ondalık). Virgül ondalık ayıracı, Ø/R/M ön ekleri ve birim harfleri atılır. Sayı yoksa null.
export function numberText(value) {
 let text=String(value??'').trim().replace(/[−–]/g,'-').replace(/\s+/g,'');
 text=text.replace(/^(ø|Ø|⌀|r|R|m|M|sr|SR)(?=[-+]?[0-9])/,'').replace(/(mm|°|derece|µm|um)$/i,'');
 if(/^[-+]?[0-9]+,[0-9]+$/.test(text)) text=text.replace(',','.');
 else if(/^[-+]?[0-9]{1,3}(\.[0-9]{3})+,[0-9]+$/.test(text)) text=text.replace(/\./g,'').replace(',','.');
 if(!/^[-+]?([0-9]+(\.[0-9]*)?|\.[0-9]+)$/.test(text)) return null;
 const negative=text.startsWith('-');
 text=text.replace(/^[-+]/,'');
 if(text.startsWith('.')) text='0'+text;
 text=text.replace(/\.$/,'');
 return (negative&&Number(text)!==0?'-':'')+text;
}

// Kesin ondalık aritmetiği (4 hane ölçekli BigInt): kayan nokta hatası olmadan nominal ± sapma.
const SCALE=10000n;
function toUnits(text) {
 const negative=text.startsWith('-'), [whole,fraction='']=text.replace('-','').split('.');
 if(fraction.length>4) return null;
 const value=BigInt(whole)*SCALE+BigInt((fraction+'0000').slice(0,4));
 return negative?-value:value;
}
function fromUnits(value) {
 const negative=value<0n, abs=negative?-value:value, whole=abs/SCALE, fraction=String(abs%SCALE).padStart(4,'0').replace(/0+$/,'');
 return (negative?'-':'')+whole+(fraction?'.'+fraction:'');
}
const add=(a,b)=>fromUnits(toUnits(a)+toUnits(b));

// Tolerans metni → {minus, plus} (işaretli sapmalar) veya {nominal, minus, plus} (metinde nominal de varsa). Anlaşılmazsa null.
// Örnekler: "±0,05", "+/-0.05", "+0,1/-0,05", "+0.1 -0.05", "0/-0,1", "25 ±0,05", "Ø25 +0,1/-0,05", "max 1,6".
export function parseTolerance(value) {
 const raw=String(value??'').trim().replace(/[−–]/g,'-').replace(/,/g,'.').replace(/\s+/g,' ');
 if(!raw) return null;
 let m=raw.match(/^(?:(.*?)\s*)?(?:±|\+\/-|\+-)\s*([0-9.]+)$/);
 if(m) { const nominal=m[1]?numberText(m[1]):null; if(m[1]&&nominal===null) return null; const d=numberText(m[2]); return d===null?null:{nominal,minus:'-'+d,plus:d}; }
 m=raw.match(/^(?:(.*?)\s+)?([+-]?[0-9.]+)\s*[/ ]\s*([+-]?[0-9.]+)$/);
 if(m&&(/[+-]/.test(m[2])||/[+-]/.test(m[3])||Number(m[2])===0||Number(m[3])===0)) {
  const nominal=m[1]?numberText(m[1]):null; if(m[1]&&nominal===null) return null;
  const a=numberText(m[2]), b=numberText(m[3]); if(a===null||b===null) return null;
  const [plus,minus]=Number(a)>=Number(b)?[a,b]:[b,a];
  return {nominal,minus,plus};
 }
 m=raw.match(/^max\.?\s*(?:ra\s*)?([0-9.]+)$/i);
 if(m) { const limit=numberText(m[1]); return limit===null?null:{nominal:limit,minus:'-'+limit,plus:'0'}; }
 return null;
}

const KEY_TRUE=/^(x|✓|✔|evet|e|var|kritik|kc|key|yes|y|1|true|\*)$/i;
// Eşlenmiş satırları balon listesi satırlarına çevirir. Dönen her satırda hatalar (Türkçe) ve kaynak satır numarası var.
export function buildRows(rows,{header,mapping}) {
 const body=header?rows.slice(1):rows, col=field=>mapping.indexOf(field);
 const cell=(row,field)=>{const i=col(field);return i<0?'':(row[i]??'').trim();};
 const result=body.map((row,index)=>{
  const errors=[], line=index+(header?2:1);
  const value={balloon_no:cell(row,'balloon_no'),description:cell(row,'description')||null,kind:'variable',nominal:null,lower_limit:null,upper_limit:null,
   unit:cell(row,'unit')||null,instrument:cell(row,'instrument')||null,is_key:KEY_TRUE.test(cell(row,'is_key'))};
  let nominal=cell(row,'nominal'), nominalNumber=numberText(nominal);
  const lower=numberText(cell(row,'lower_limit')), upper=numberText(cell(row,'upper_limit'));
  const minus=numberText(cell(row,'minus_tol')), plus=numberText(cell(row,'plus_tol'));
  let tolerance=cell(row,'tolerance')?parseTolerance(cell(row,'tolerance')):null;
  // Nominal hücresinde tolerans da yazılıysa ("25 ±0,05"): ayrıştırılır.
  if(nominal&&nominalNumber===null) {
   const inline=parseTolerance(nominal);
   if(inline?.nominal) {nominalNumber=inline.nominal;tolerance=tolerance??inline;}
  }
  if(cell(row,'tolerance')&&!tolerance) errors.push('Tolerans anlaşılamadı ("'+cell(row,'tolerance')+'"); sınırları elle girin.');
  if(tolerance?.nominal&&nominalNumber===null) nominalNumber=tolerance.nominal;
  const hasNumbers=nominalNumber!==null||lower!==null||upper!==null||minus!==null||plus!==null||tolerance;
  if(!hasNumbers&&/[0-9]/.test(nominal)) {
   // Rakam var ama okunamadı (ör. "Ø25 H7" geçme toleransı, "M6x1"): sessizce uygun/uygun değil yapılmaz.
   errors.push('Nominal anlaşılamadı ("'+nominal+'"); sınırları elle girin veya türü "Uygun / uygun değil" yapın.');
   value.description=value.description?value.description+' — '+nominal:nominal;
  } else if(!hasNumbers) {
   // Sayı yok: uygun / uygun değil (ör. "Çapak yok", "Genel görünüş"). Nominal hücresindeki metin tanıma eklenir.
   value.kind='attribute';
   if(nominal) value.description=value.description?value.description+' — '+nominal:nominal;
  } else if(lower!==null&&upper!==null) {
   value.lower_limit=lower;value.upper_limit=upper;value.nominal=nominalNumber??null;
   if(value.nominal===null) errors.push('Nominal değer eksik.');
  } else if(nominalNumber!==null&&(minus!==null||plus!==null||tolerance)) {
   const lo=tolerance?tolerance.minus:(minus??'0'), hi=tolerance?tolerance.plus:(plus??'0');
   // Alt sapma sütununa işaretsiz yazılmışsa (0,05) eksi kabul edilir.
   const loSigned=!tolerance&&minus!==null&&!String(cell(row,'minus_tol')).trim().startsWith('+')&&!lo.startsWith('-')?'-'+lo:lo;
   value.nominal=nominalNumber;
   if([nominalNumber,loSigned,hi].some(x=>toUnits(x.replace(/^-/,''))===null)) errors.push('En çok 4 ondalık hane girilebilir.');
   else {value.lower_limit=add(nominalNumber,loSigned);value.upper_limit=add(nominalNumber,hi);}
  } else if(nominalNumber!==null) {
   errors.push('Tolerans eksik: alt/üst sınır veya sapma sütunu eşleyin (genel tolerans uygulanmaz).');
   value.nominal=nominalNumber;
  } else errors.push('Nominal değer eksik.');
  // Backend kurallarıyla aynı denetimler.
  if(!value.balloon_no) errors.push('Balon no boş.');
  else if([...value.balloon_no].length>20) errors.push('Balon no en çok 20 karakter.');
  if(value.description&&[...value.description].length>200) errors.push('Tanım en çok 200 karakter.');
  if(value.unit&&[...value.unit].length>10) errors.push('Birim en çok 10 karakter.');
  if(value.instrument&&[...value.instrument].length>50) errors.push('Ölçü aleti en çok 50 karakter.');
  if(value.kind==='variable') {
   for(const [name,x] of [['Nominal',value.nominal],['Alt sınır',value.lower_limit],['Üst sınır',value.upper_limit]]) {
    if(x!==null&&!/^-?[0-9]{1,10}(\.[0-9]{1,4})?$/.test(x)) errors.push(name+' en çok 10 tam ve 4 ondalık hane olabilir.');
   }
   if(value.lower_limit!==null&&value.upper_limit!==null&&Number(value.lower_limit)>Number(value.upper_limit)) errors.push('Alt sınır üst sınırdan büyük.');
  }
  return {line,value,errors};
 });
 // Tekrar eden balon no (büyük/küçük harf farkı sayılmaz).
 const seen=new Map();
 for(const r of result) {
  const key=r.value.balloon_no.toLocaleLowerCase('tr-TR');
  if(!key) continue;
  if(seen.has(key)) r.errors.push('Balon no '+seen.get(key)+'. satırda da var.'); else seen.set(key,r.line);
 }
 return result;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — balon listesi içe aktarma yardımcıları (saf fonksiyonlar, ağ ve DOM yok).
 * Kalite Excel'deki balon listesini seçip kopyalar, ekrana yapıştırır: parseClipboard hücreleri ayırır, guessMapping başlıklardan sütunları tahmin eder
 * (kullanıcı değiştirebilir), buildRows her satırı balon listesi satırına çevirir ve hataları satır numarasıyla döndürür. Tolerans üç biçimde okunur:
 * alt/üst sınır sütunları, nominal + sapma sütunları veya tek hücrede metin. Genel tolerans (ör. ISO 2768) otomatik uygulanmaz: toleranssız ölçü hata verir.
 */
