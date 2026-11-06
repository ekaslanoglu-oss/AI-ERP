// Ortak doğrulayıcılar.
import { bad,plainBody,versionValue,requiredText,optionalText,booleanValue,onlyQuery,paging,searchText,activeFilter } from '../../core/validation.js';
// Taraf türleri ve adres türleri.
export const PARTY_KINDS=Object.freeze(['company','individual']);
export const ADDRESS_KINDS=Object.freeze(['billing','shipping','other']);
// Taraf başına en çok adres ve yetkili.
const MAX_CHILDREN=20;
// BIGINT kimlik metni.
const ID=/^[1-9][0-9]{0,17}$/;
// Basit e-posta biçimi (DB CHECK ile uyumlu); küçük harfe çevrilir.
const EMAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Telefon: rakam, +, boşluk, tire, parantez (3–30).
const PHONE=/^[+0-9() -]{3,30}$/;
// Ülke kodu: ISO 3166-1 alpha-2.
function countryValue(value) {
 // İki büyük harf.
 if(typeof value!=='string' || !/^[A-Za-z]{2}$/.test(value.trim())) throw bad('INVALID_COUNTRY');
 // Büyük harf.
 return value.trim().toUpperCase();
// countryValue sonu.
}
// Vergi/kimlik no ham değeri: boşluk ve noktalama atılır, büyük harfe çevrilir; boş → null.
export function taxIdValue(value) {
 // Boş değer.
 if(value===undefined || value===null || (typeof value==='string' && !value.trim())) return null;
 // Metin değilse hata.
 if(typeof value!=='string') throw bad('INVALID_TAX_ID');
 // Boşluk, nokta, tire atılır.
 const text=value.replace(/[\s.-]/g,'').toUpperCase();
 // Harf/rakam, en çok 30.
 if(!/^[A-Z0-9]{1,30}$/.test(text)) throw bad('INVALID_TAX_ID');
 // Değer.
 return text;
// taxIdValue sonu.
}
// Tür + ülke + vergi no birleşik kuralı (DB CHECK ile aynı): TR şirket 10 hane (VKN), TR şahıs 11 hane (TCKN).
export function checkTaxRule({kind,country_code:country,tax_id:taxId}) {
 // Vergi no yoksa veya ülke TR değilse ek kural yok.
 if(taxId===null || country!=='TR') return;
 // Şirket 10, şahıs 11 rakam.
 if(!(kind==='company'?/^[0-9]{10}$/:/^[0-9]{11}$/).test(taxId)) throw bad('INVALID_TAX_ID');
// checkTaxRule sonu.
}
// Adres girdisi (id varsa mevcut satır güncellenir).
function addressValue(item,defaultCountry) {
 // İzinli alanlar.
 plainBody(item,['id','kind','address','city','country_code']);
 // Tür.
 if(!ADDRESS_KINDS.includes(item.kind)) throw bad('INVALID_ADDRESS');
 // Kimlik (varsa), açık adres, şehir, ülke.
 if(item.id!==undefined && (typeof item.id!=='string' || !ID.test(item.id))) throw bad('INVALID_ADDRESS');
 return {id:item.id??null,kind:item.kind,address:requiredText(item.address,500,'INVALID_ADDRESS',{multiline:true}),city:requiredText(item.city,100,'INVALID_ADDRESS'),
  country_code:item.country_code===undefined?defaultCountry:countryValue(item.country_code)};
// addressValue sonu.
}
// Yetkili girdisi (kişisel veri).
function contactValue(item) {
 // İzinli alanlar.
 plainBody(item,['id','name','email','phone']);
 // Kimlik (varsa).
 if(item.id!==undefined && (typeof item.id!=='string' || !ID.test(item.id))) throw bad('INVALID_CONTACT');
 // E-posta ve telefon isteğe bağlı.
 const email=optionalText(item.email,254,'INVALID_CONTACT'), phone=optionalText(item.phone,30,'INVALID_CONTACT');
 if((email && !EMAIL.test(email)) || (phone && !PHONE.test(phone))) throw bad('INVALID_CONTACT');
 // Değer.
 return {id:item.id??null,name:requiredText(item.name,120,'INVALID_CONTACT'),email:email?email.toLowerCase():null,phone};
// contactValue sonu.
}
// Alt liste: dizi, en çok 20, aynı id iki kez yok.
function childList(value,map,code) {
 // Dizi ve sınır.
 if(!Array.isArray(value) || value.length>MAX_CHILDREN) throw bad(code);
 // Elemanlar.
 const items=value.map(map);
 // Tekrar eden id.
 const ids=items.filter(item=>item.id).map(item=>item.id); if(new Set(ids).size!==ids.length) throw bad(code);
 // Liste.
 return items;
// childList sonu.
}
// Taraf oluşturma girdisi (accounting ucu ve müşteri oluşturma ortak kullanır).
export function partyCreateInput(body) {
 // İzinli alanlar.
 plainBody(body,['kind','legal_name','country_code','tax_id','tax_office','addresses','contacts']);
 // Tür (varsayılan şirket), ülke (varsayılan TR).
 const kind=body.kind??'company'; if(!PARTY_KINDS.includes(kind)) throw bad('INVALID_PARTY_KIND');
 const country=body.country_code===undefined?'TR':countryValue(body.country_code);
 // Alanlar.
 const input={kind,legal_name:requiredText(body.legal_name,200,'INVALID_LEGAL_NAME'),country_code:country,tax_id:taxIdValue(body.tax_id),tax_office:optionalText(body.tax_office,100,'INVALID_TAX_OFFICE'),
  // Adres ve yetkili listeleri (yeni kayıtta id olamaz).
  addresses:childList(body.addresses??[],item=>addressValue(item,country),'INVALID_ADDRESS'),contacts:childList(body.contacts??[],contactValue,'INVALID_CONTACT')};
 // Yeni kayıtta mevcut satır kimliği verilemez.
 if(input.addresses.some(item=>item.id) || input.contacts.some(item=>item.id)) throw bad('UNKNOWN_FIELD');
 // Birleşik vergi kuralı.
 checkTaxRule(input);
 // Doğrulanmış girdi.
 return input;
// partyCreateInput sonu.
}
// Taraf güncelleme girdisi: sürüm + verilen alanlar; listeler tam liste olarak verilir.
export function partyUpdateInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','kind','legal_name','country_code','tax_id','tax_office','active','addresses','contacts']);
 // En az bir değişiklik alanı.
 if(!['kind','legal_name','country_code','tax_id','tax_office','active','addresses','contacts'].some(key=>body[key]!==undefined)) throw bad('NO_CHANGES');
 // Tür.
 if(body.kind!==undefined && !PARTY_KINDS.includes(body.kind)) throw bad('INVALID_PARTY_KIND');
 // Yalnız verilen alanlar (adres ülkesi verilmezse taraf ülkesi sonra uygulanır).
 return {version:versionValue(body.version),
  ...(body.kind!==undefined?{kind:body.kind}:{}),...(body.legal_name!==undefined?{legal_name:requiredText(body.legal_name,200,'INVALID_LEGAL_NAME')}:{}),
  ...(body.country_code!==undefined?{country_code:countryValue(body.country_code)}:{}),...(body.tax_id!==undefined?{tax_id:taxIdValue(body.tax_id)}:{}),
  ...(body.tax_office!==undefined?{tax_office:optionalText(body.tax_office,100,'INVALID_TAX_OFFICE')}:{}),
  ...(body.active!==undefined?{active:booleanValue(body.active,'INVALID_ACTIVE')}:{}),
  ...(body.addresses!==undefined?{addresses:childList(body.addresses,item=>addressValue(item,undefined),'INVALID_ADDRESS')}:{}),
  ...(body.contacts!==undefined?{contacts:childList(body.contacts,contactValue,'INVALID_CONTACT')}:{})};
// partyUpdateInput sonu.
}
// GET /parties sorgusu.
export function partyListQuery(query={}) {
 // İzinli parametreler.
 onlyQuery(query,['q','active','kind','limit','offset']);
 // Tür süzgeci.
 if(query.kind!==undefined && !PARTY_KINDS.includes(query.kind)) throw bad('INVALID_FILTER');
 // Doğrulanmış süzgeç.
 return {q:searchText(query.q),active:activeFilter(query.active),kind:query.kind??null,...paging(query)};
// partyListQuery sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / girdi şeması (cari). Müşteri oluşturma da bu doğrulayıcıları public index üzerinden kullanır.
 * Vergi no: boşluk/nokta/tire atılır, büyük harfe çevrilir; TR'de şirket 10 hane (VKN), şahıs 11 hane (TCKN); diğer ülkeler
 * harf/rakam ≤ 30. Güncellemede tür/ülke/vergi no birlikte değerlendirilir (servis birleşik durumu checkTaxRule ile denetler).
 * Adres ve yetkili listeleri en çok 20'dir; tam liste olarak verilir: id'li satır güncellenir, id'siz eklenir, listede
 * olmayan silinir. Yetkili e-postası küçük harfe çevrilir. Bilinmeyen alan 400 UNKNOWN_FIELD.
 */
