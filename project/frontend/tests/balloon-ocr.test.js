// Taranmış resimden ölçü okuma (K-143): işaret düzeltme, satır birleştirme, dikey yazının yeri, çift okuma, benek temizleme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { repairText,linesFromTsv,ocrCandidates,mergeCandidates,needsOcr,hasHiddenText,median3,noiseLevel,NOISY } from '../src/features/quality/balloon-ocr.js';

test('OCR: misread ± and Ø are repaired, other texts stay as they are',()=>{
 for(const [read,wanted] of [['120 +0.1','120 ±0.1'],['88 +£0.15','88 ±0.15'],['120 20.1','120 ±0.1'],['73.6 $0.1','73.6 ±0.1'],['73.6 £0 1','73.6 ±0.1'],['98:1 20.1','98.1 ±0.1'],['@25.4 +0.02','Ø25.4 ±0.02'],['©50 £0.03','Ø50 ±0.03'],
  ['O12 H7','Ø12 H7'],['2x 06.5','2x Ø6.5'],['4x @5.2 +0.1','4x Ø5.2 ±0.1'],['08.05 20.015','Ø8.05 ±0.015'],['60° =1','60° ±1'],['RO.8','R0.8'],['0.5x45°','0.5x45°'],['0.8','0.8'],['M8x1.25','M8x1.25'],['Ra 1.6','Ra 1.6'],
  ['25 +0.1/-0.2','25 +0.1/-0.2'],['$31.75 £0.02','Ø31.75 ±0.02'],['P18 H7','Ø18 H7'],['?28 h6','Ø28 h6'],['2x $10 +£0.05','2x Ø10 ±0.05'],['Méx1','M6x1'],['41.7 0.1','41.7 ±0.1'],['9.525 10:013','9.525 10:013'],['15.9 10.1','15.9 ±0.1'],['15° +05','15° ±0.5'],['1:1','1:1'],['R3','R3']]) assert.equal(repairText(read),wanted,read);
});
const row=(line,x,y,w,h,conf,text)=>['5','1','1','1',line,'1',x,y,w,h,conf,text].join('\t');
test('OCR: words of a line join, boxes map back from the turned page, notes are not dimensions',()=>{
 const lines=linesFromTsv(['level\tpage_num',row(1,100,200,60,30,95,'120'),row(1,170,200,70,30,80,'+0.1'),row(2,300,400,200,30,90,'MALZEME'),row(3,500,500,40,30,40,'655')].join('\n'));
 assert.deepEqual(lines[0],{text:'120 +0.1',conf:80,x:100,y:200,r:240,b:230});
 const [flat,...rest]=ocrCandidates(lines,{width:1000,height:2000});
 assert.equal(rest.length,0);// MALZEME ölçü değil; güveni düşük yalın sayı atılır
 assert.deepEqual([flat.value.nominal,flat.value.lower_limit,flat.value.upper_limit,flat.box],['120','119.9','120.1',{x:0.1,y:0.1,w:0.14,h:0.015}]);
 // Saat yönünde çevrilmiş sayfa (2000×1000): dik sayfada x=y', y=yükseklik−sağ kenar.
 const [up]=ocrCandidates(linesFromTsv(row(1,1000,300,140,30,90,'80')),{width:1000,height:2000,rotated:true});
 assert.deepEqual(up.px,{x:300,y:860,w:30,h:140});
});
test('OCR: the surer reading wins when two overlap; only pages without text are read; specks are cleaned',()=>{
 const at=(x,conf)=>({box:{x,y:0.1,w:0.1,h:0.02},conf});
 assert.deepEqual(mergeCandidates([at(0.1,50),at(0.15,90),at(0.5,40)]).map(c=>c.conf),[90,40]);
 assert.equal(needsOcr([{str:' '},{str:'A3'}]),true);assert.equal(needsOcr(Array(6).fill({str:'25'})),false);
 assert.equal(hasHiddenText({fnArray:[OPS.beginText,OPS.setTextRenderingMode],argsArray:[null,[3]]}),true);assert.equal(hasHiddenText({fnArray:[OPS.setTextRenderingMode],argsArray:[[0]]}),false);
 const page=new Uint8Array(100).fill(255);page[45]=0;assert.ok(median3(page,10,10).every(v=>v===255));
 const noisy=Uint8Array.from({length:7000},(_,i)=>i%2?255:180);assert.ok(noiseLevel(noisy)>NOISY);assert.equal(noiseLevel(page.fill(255)),0);
});
