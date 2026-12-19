// CMM raporundan ölçü doldurma (K-120): rapor metni (CSV / TXT dosyası ya da Excel'den yapıştırma) tarayıcıda okunur, sunucuya gitmez.
// Şablon (quality.column_mappings) balon no ve ölçülen değer sütununu söyler; satırlar iş emri adımının balonlarıyla balon no'dan eşleşir. Her rapor tek parça.

const SEPARATORS={tab:'\t',semicolon:';',comma:','};
const lower=value=>String(value??'').trim().toLocaleLowerCase('tr');

// Ayırıcı: şablonda "otomatik" ise ilk dolu satırlarda en çok geçen (sekme > noktalı virgül > virgül).
export function detectDelimiter(text) {
 const lines=String(text??'').split(/\r\n?|\n/).filter(line=>line.trim()).slice(0,20);
 for(const key of ['tab','semicolon','comma']) if(lines.some(line=>line.includes(SEPARATORS[key]))) return key;
 return 'tab';
}
// Ayrılmış metin: tırnaklı hücre ayırıcı, satır sonu ve "" içerebilir. Boş satırlar atılır, hücreler kırpılır.
export function parseDelimited(text,delimiter='auto') {
 const key=delimiter==='auto'?detectDelimiter(text):delimiter, separator=SEPARATORS[key]??'\t';
 const rows=[];let row=[],cell='',quoted=false;
 const source=String(text??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 for(let i=0;i<source.length;i++) {
  const char=source[i];
  if(quoted) {
   if(char==='"'&&source[i+1]==='"'){cell+='"';i++;}
   else if(char==='"') quoted=false;
   else cell+=char;
  } else if(char==='"'&&cell.trim()==='') {quoted=true;cell='';}
  else if(char===separator){row.push(cell);cell='';}
  else if(char==='\n'){row.push(cell);rows.push(row);row=[];cell='';}
  else cell+=char;
 }
 if(cell!==''||row.length) {row.push(cell);rows.push(row);}
 return rows.map(r=>r.map(c=>c.replace(/[\u0000-\u001f\u007f]+/g,' ').trim())).filter(r=>r.some(Boolean));
}
// Ölçülen değer: ondalık işareti şablondan; boşluklar atılır. Sayı değilse null.
export function numberValue(raw,decimalSeparator) {
 let text=String(raw??'').replace(/\s+/g,'');
 if(decimalSeparator==='comma') text=text.replace(/\./g,'').replace(',','.');
 else text=text.replace(/,/g,'');
 return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)?String(Number(text)):null;
}
// Balon no: şablondaki önek (ör. "B" ya da "Balon ") büyük/küçük harf farkı gözetmeden atılır.
export function balloonValue(raw,prefix) {
 let text=String(raw??'').trim();
 if(prefix && lower(text).startsWith(lower(prefix))) text=text.slice(prefix.length).trim();
 return text;
}
// Satırları şablona göre okur: [{balloon,raw,value}] (balonu boş satırlar atılır) ya da {error}.
export function readReport(rows,mapping) {
 let balloonIndex,valueIndex,data;
 if(mapping.header_row) {
  const header=rows[mapping.header_row-1];
  if(!header) return {error:`Raporda ${mapping.header_row}. satır (başlık) yok.`};
  balloonIndex=header.findIndex(cell=>lower(cell)===lower(mapping.balloon_column));
  valueIndex=header.findIndex(cell=>lower(cell)===lower(mapping.value_column));
  const missing=[[balloonIndex,mapping.balloon_column],[valueIndex,mapping.value_column]].filter(([index])=>index<0).map(([,name])=>`"${name}"`);
  if(missing.length) return {error:`Başlık satırında ${missing.join(' ve ')} sütunu bulunamadı. Şablonu ya da raporu kontrol edin.`};
  data=rows.slice(mapping.header_row);
 } else {
  balloonIndex=Number(mapping.balloon_column)-1;valueIndex=Number(mapping.value_column)-1;data=rows;
 }
 return {rows:data.map(row=>({balloon:balloonValue(row[balloonIndex],mapping.balloon_prefix),raw:row[valueIndex]??'',value:numberValue(row[valueIndex],mapping.decimal_separator)}))
  .filter(row=>row.balloon)};
}
// Rapor satırlarını adımın ölçüleriyle eşler.
// characteristics: [{id,balloon_no,kind}] (yalnız sayısal ölçüler dolar). Dönüş: values {karakteristik id → değer}, ve özet listeleri.
export function applyMapping(rows,mapping,characteristics) {
 const report=readReport(rows,mapping);
 if(report.error) return {error:report.error};
 const byBalloon=new Map(characteristics.map(ch=>[lower(ch.balloon_no),ch]));
 const values={}, unmatched=[], invalid=[], duplicates=[], attributes=[];
 for(const {balloon,raw,value} of report.rows) {
  const ch=byBalloon.get(lower(balloon));
  if(!ch){unmatched.push(balloon);continue;}
  if(ch.kind==='attribute'){attributes.push(ch.balloon_no);continue;}
  if(value===null){invalid.push({balloon:ch.balloon_no,value:raw});continue;}
  if(Object.hasOwn(values,ch.id)){duplicates.push(ch.balloon_no);continue;}
  values[ch.id]=value;
 }
 const missing=characteristics.filter(ch=>ch.kind!=='attribute'&&!Object.hasOwn(values,ch.id)).map(ch=>ch.balloon_no);
 return {values,matched:Object.keys(values).length,unmatched,invalid,duplicates,attributes:[...new Set(attributes)],missing};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality — CMM raporu okuma ve balon eşleme (K-120), DOM'suz ve birim testli (tests/cmm-import.test.js).
 * Tablet (Atölye) adet kaydı ve ilk parça ölçümü formları bu sonuçla alanları doldurur; ölçümler olağan atölye komutuyla gönderilir ve sunucuda doğrulanır.
 */
