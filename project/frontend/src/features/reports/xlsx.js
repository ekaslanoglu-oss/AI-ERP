// Küçük Excel (.xlsx) yazıcısı (K-137): bağımlılık yok. Dosya sıkıştırılmamış bir ZIP'tir; metinler formül olarak yorumlanmaz (inlineStr).
const encoder=new TextEncoder();
const CRC=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++) n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes) c=CRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
// 1 Ocak 1980: dosya içi zaman damgası sabit, aynı veri aynı dosyayı verir.
const DOS_DATE=0x21;
function zip(files) {
 const parts=[],central=[];let offset=0;
 for(const [name,text] of files) {
  const label=encoder.encode(name), data=encoder.encode(text), crc=crc32(data);
  const local=new DataView(new ArrayBuffer(30)), entry=new DataView(new ArrayBuffer(46));
  local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(6,0x800,true);local.setUint16(12,DOS_DATE,true);
  local.setUint32(14,crc,true);local.setUint32(18,data.length,true);local.setUint32(22,data.length,true);local.setUint16(26,label.length,true);
  entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true);entry.setUint16(6,20,true);entry.setUint16(8,0x800,true);entry.setUint16(14,DOS_DATE,true);
  entry.setUint32(16,crc,true);entry.setUint32(20,data.length,true);entry.setUint32(24,data.length,true);entry.setUint16(28,label.length,true);entry.setUint32(42,offset,true);
  parts.push(new Uint8Array(local.buffer),label,data);central.push(new Uint8Array(entry.buffer),label);offset+=30+label.length+data.length;
 }
 const size=central.reduce((sum,part)=>sum+part.length,0), end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
 const all=[...parts,...central,new Uint8Array(end.buffer)], out=new Uint8Array(offset+size+22);let at=0;
 for(const part of all) {out.set(part,at);at+=part.length;}
 return out;
}
// XML'de geçersiz denetim karakterleri atılır.
const xml=text=>String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
export function columnName(index) {let name='';for(let n=index+1;n>0;n=Math.floor((n-1)/26)) name=String.fromCharCode(65+(n-1)%26)+name;return name;}
const serial=day=>Math.round((Date.parse(day+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000);
// Hücre: null, sayı, metin, {date:'YYYY-MM-DD'} ya da {percent:12.5}. Biçimler (cellXfs): 1 başlık, 2 tarih, 3 yüzde.
function cellXml(value,ref,bold) {
 if(value===null||value===undefined||value==='') return '';
 if(typeof value==='number') return `<c r="${ref}"><v>${value}</v></c>`;
 if(value.date) return `<c r="${ref}" s="2"><v>${serial(value.date)}</v></c>`;
 if(value.percent!==undefined) return `<c r="${ref}" s="3"><v>${Number((value.percent/100).toFixed(6))}</v></c>`;
 return `<c r="${ref}" t="inlineStr"${bold?' s="1"':''}><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}
const width=value=>value===null||value===undefined?0:typeof value==='object'?10:String(value).length;
function sheetXml({rows,header}) {
 const count=Math.max(1,...rows.map(row=>row.length)), widths=Array.from({length:count},(_,i)=>{let w=8;for(const row of rows) w=Math.max(w,width(row[i]));return Math.min(w,48)+2;});
 return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`+
  (header?'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':'')+
  `<cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`+
  `<sheetData>${rows.map((row,r)=>`<row r="${r+1}">${row.map((value,c)=>cellXml(value,columnName(c)+(r+1),r===0)).join('')}</row>`).join('')}</sheetData>`+
  (header&&rows.length>1?`<autoFilter ref="A1:${columnName(count-1)}${rows.length}"/>`:'')+'</worksheet>';
}
// Sayfa adı: Excel'in yasak karakterleri atılır, en çok 31 karakter, tekrar etmez.
export function sheetNames(names) {
 const used=new Set();
 return names.map(name=>{const base=name.replace(/[[\]:*?/\\]/g,' ').trim().slice(0,31)||'Sayfa';let result=base;
  for(let n=2;used.has(result.toLocaleLowerCase('tr-TR'));n++) result=base.slice(0,31-String(n).length-1)+' '+n;
  used.add(result.toLocaleLowerCase('tr-TR'));return result;});
}
export function workbook(sheets) {
 const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', main='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg='http://schemas.openxmlformats.org/package/2006';
 const names=sheetNames(sheets.map(s=>s.name)), type='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 return zip([
  ['[Content_Types].xml',`${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${type}worksheet+xml"/>`).join('')}</Types>`],
  ['_rels/.rels',`${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',`${head}<workbook xmlns="${main}" xmlns:r="${rel}"><bookViews><workbookView/></bookViews><sheets>${names.map((name,i)=>`<sheet name="${xml(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',`${head}<Relationships xmlns="${pkg}/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',`${head}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
  ...sheets.map((sheet,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheetXml(sheet)]),
 ]);
}
