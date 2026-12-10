import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyParty,partyBody,partBody,cardQuery} from '../src/shared/card-data.js';
import {partyCreateInput,partyUpdateInput,partyListQuery} from '../../backend/src/modules/accounting/schemas.js';
import {partUpdateInput,partListQuery} from '../../backend/src/modules/production/schemas.js';

test('Yeni cari yalnız oluşturma alanlarını gönderir, ilk sıfır korunur',()=>{
 const body=partyBody({...emptyParty(),legal_name:'  Örnek  ',country_code:'tr',tax_id:'0123456789',active:true,version:1});
 assert.equal(body.legal_name,'Örnek');
 assert.equal(body.tax_id,'0123456789');
 assert.equal(body.country_code,'TR');
 assert.deepEqual(partyCreateInput(body),body);
});
test('Şahıs ve şirket vergi numaraları farklı uzunluktadır',()=>{
 const body=partyBody({...emptyParty(),legal_name:'Örnek',tax_id:'01234567890'});
 assert.throws(()=>partyCreateInput(body));
 assert.equal(partyCreateInput({...body,kind:'individual'}).tax_id,body.tax_id);
});
test('Mevcut alt kayıt kimlikleri korunur, yeni satıra kimlik verilmez',()=>{
 const row={...emptyParty(),id:'22',active:false,version:3,legal_name:'Örnek',addresses:[
  {id:'9007199254740993',country_code:'TR',city:'Ankara',address:'Adres',kind:'billing'},
  {country_code:'de',city:'Berlin',address:'Test',kind:'shipping'}],
  contacts:[{id:'9',name:'Ad Soyad',email:'test@example.org',phone:null}]};
 const body=partyBody(row);
 assert.equal('id' in body.addresses[1],false);
 const parsed=partyUpdateInput(body);
 assert.equal(parsed.version,3);
 assert.equal(parsed.active,false);
 assert.equal(parsed.addresses[0].id,'9007199254740993');
 assert.equal(parsed.contacts[0].id,'9');
 assert.equal(parsed.addresses[1].country_code,'DE');
});
test('Parça güncellemesinde sipariş, müşteri ve numara gönderilmez',()=>{
 const data=partBody({version:4,name:' Burç ',active:true,material_grade:'C45',material_size:'',orders:[],part_no:'P01',customer:{id:'3'}});
 assert.deepEqual(partUpdateInput(data),{version:4,name:'Burç',active:true,material_grade:'C45',material_size:null});
});
test('Pasif filtresi, özel karakterler ve sayfa konumu korunur',()=>{
 const query=filters=>Object.fromEntries(new URLSearchParams(cardQuery(filters,25)));
 const party=partyListQuery(query({q:' A & B ',active:'false',kind:'company'}));
 assert.deepEqual([party.q,party.active,party.kind,party.offset],['A & B',false,'company',25]);
 const part=partListQuery(query({q:'',active:''}));
 assert.deepEqual([part.active,part.offset,part.limit],[null,25,25]);
});
