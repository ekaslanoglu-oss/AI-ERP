// Balon listesi (K-090) gövde doğrulaması: DB gerektirmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveInput,characteristicValue,MAX_BALLOONS } from '../../src/modules/quality/control-plans.js';
const variable=(no,extra={})=>({balloon_no:no,description:'Ø25 delik',kind:'variable',nominal:'25',lower_limit:'24.95',upper_limit:'25.05',unit:'mm',instrument:'Kumpas',...extra});
const code=work=>{try{work();}catch(error){return [error.status,error.code??error.message];}return null;};
const errorCode=work=>{try{work();}catch(error){return error.message;}return null;};

test('Balloon list: valid rows, attribute rows and key flag',()=>{
 const input=saveInput({version:null,notes:null,characteristics:[variable('1'),{balloon_no:'2',description:'Çapak yok',kind:'attribute',unit:null,instrument:null,is_key:true},
  variable('3',{nominal:'-0',lower_limit:'-0.1',upper_limit:'0.1',is_key:false})]});
 assert.equal(input.version,null);
 assert.deepEqual(input.characteristics.map(ch=>[ch.balloon_no,ch.kind,ch.nominal,ch.is_key]),[['1','variable','25',false],['2','attribute',null,true],['3','variable','0',false]]);
 // Sayı string olarak korunur (NUMERIC).
 assert.equal(input.characteristics[0].lower_limit,'24.95');
 // Boş liste kaydedilebilir (liste temizlenir).
 assert.deepEqual(saveInput({version:3,notes:'Rev B',characteristics:[]}),{version:3,notes:'Rev B',characteristics:[]});
});

test('Balloon list: invalid rows are rejected with field codes',()=>{
 const reject=(row,expected)=>assert.equal(errorCode(()=>characteristicValue(row)),expected,JSON.stringify(row));
 reject(variable('1',{lower_limit:'25.1'}),'INVALID_LIMITS');
 reject(variable('1',{nominal:'25,0'}),'INVALID_LIMITS');
 reject(variable('1',{nominal:25}),'INVALID_LIMITS');
 reject(variable('1',{upper_limit:'25.00001'}),'INVALID_LIMITS');
 reject(variable(''),'INVALID_BALLOON_NO');
 reject(variable('1'.repeat(21)),'INVALID_BALLOON_NO');
 reject({balloon_no:'1',kind:'attribute',nominal:'1'},'INVALID_CHARACTERISTIC');
 reject(variable('1',{kind:'gdt'}),'INVALID_CHARACTERISTIC');
 reject(variable('1',{unit:'milimetreler'}),'INVALID_CHARACTERISTIC');
 reject(variable('1',{is_key:'evet'}),'INVALID_CHARACTERISTIC');
 reject(variable('1',{extra:true}),'UNKNOWN_FIELD');
 reject(variable('1',{description:'satır\nsonu'}),'INVALID_CHARACTERISTIC');
 reject(null,'INVALID_CHARACTERISTIC');
});

test('Balloon list: duplicates, size limit and version',()=>{
 // Balon numarası listede tekrar etmez; büyük/küçük harf farkı sayılmaz.
 assert.equal(errorCode(()=>saveInput({version:null,notes:null,characteristics:[variable('1A'),variable('1a')]})),'DUPLICATE_BALLOON_NO');
 assert.equal(errorCode(()=>saveInput({version:null,notes:null,characteristics:[variable(' 4'),variable('4 ')]})),'DUPLICATE_BALLOON_NO');
 const many=Array.from({length:MAX_BALLOONS+1},(_,index)=>variable(String(index+1)));
 assert.equal(errorCode(()=>saveInput({version:null,notes:null,characteristics:many})),'INVALID_CHARACTERISTIC');
 assert.equal(saveInput({version:null,notes:null,characteristics:many.slice(0,MAX_BALLOONS)}).characteristics.length,MAX_BALLOONS);
 assert.equal(errorCode(()=>saveInput({version:-1,notes:null,characteristics:[]})),'INVALID_VERSION');
 assert.equal(errorCode(()=>saveInput({version:'2',notes:null,characteristics:[]})),'INVALID_VERSION');
 assert.equal(errorCode(()=>saveInput({version:null,notes:null,characteristics:{}})),'INVALID_CHARACTERISTIC');
 assert.equal(errorCode(()=>saveInput({version:null,characteristics:[],part_revision_id:'1'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>saveInput({version:null,notes:null,characteristics:[]})),null);
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / balon listesi (K-090) birim testi. Satır kuralı iş emri ölçüsüyle aynıdır (alt ≤ üst, ondalık nokta, uygun/uygun değilde
 * değer yok); balon numarası listede tekildir (büyük/küçük harf ve baş/son boşluk farkı sayılmaz); en çok 500 satır; sürüm null (ilk kayıt) veya tam sayı.
 */
