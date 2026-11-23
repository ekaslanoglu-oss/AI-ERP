// Ortak doğrulayıcılar.
import { bad,plainBody,versionValue,requiredText,booleanValue,bodyId,onlyQuery,paging,searchText,activeFilter } from '../../core/validation.js';
// Cari girdi doğrulayıcıları (accounting public index).
import { partyCreateInput,partyUpdateInput } from '../accounting/index.js';
// Türkçe ve aksanlı harflerin ASCII karşılıkları (ön ek önerisi için).
const TRANSLITERATION={'Ç':'C','ç':'C','Ğ':'G','ğ':'G','İ':'I','ı':'I','Ö':'O','ö':'O','Ş':'S','ş':'S','Ü':'U','ü':'U'};
// Unvan sonundaki şirket türü ekleri (öneride atlanır).
const COMPANY_SUFFIXES=new Set(['A','S','AS','LTD','STI','SAN','TIC','VE','INC','LLC','GMBH','CO','CORP','AG','SA','SRL','BV','PLC','LIMITED','KOLL','KOM']);
// Müşteri kodu ön eki: tam 3 büyük harf.
const PREFIX=/^[A-Z]{3}$/;
// Şart kodu: büyük harf/rakam ile başlar (DB CHECK ile aynı).
const REQUIREMENT_CODE=/^[A-Z0-9][A-Z0-9_.-]{0,39}$/;
// Kod adaylarında sesli harfler (ünsüz adaylar önce denenir).
const VOWELS=new Set(['A','E','I','O','U']);
// Unvanın harf kelimeleri: Türkçe harfler çevrilir, aksanlar atılır, sondaki şirket ekleri düşer, rakamlar atlanır.
function nameWords(legalName) {
 // Metin değilse kelime yok.
 if(typeof legalName!=='string') return [];
 // Türkçe harfler çevrilir, kalan aksanlar atılır, büyük harfe çevrilir.
 const ascii=[...legalName].map(char=>TRANSLITERATION[char]??char).join('').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
 // Harf/rakam kelimeleri.
 const words=ascii.split(/[^A-Z0-9]+/).filter(Boolean);
 // Sondaki şirket türü ekleri atılır (en az bir kelime kalır).
 while(words.length>1 && COMPANY_SUFFIXES.has(words[words.length-1])) words.pop();
 // Yalnız harfler.
 return words.map(word=>word.replace(/[^A-Z]/g,'')).filter(Boolean);
// nameWords sonu.
}
// Unvandan müşteri kodu adayları, öncelik sırasıyla (K-074): ilk üç harf; kelime baş harfleri (3+ kelime); ilk harf + ikinci
// kelimenin iki harfi, ilk iki harf + ikinci kelimenin baş harfi; ilk harf + sonraki ünsüz çiftleri; ilk harf + sonraki harf çiftleri.
// Ör. "Sağlık Ltd." → SAG, SGL, SGK, SLK, … Yeterli harf yoksa boş liste. Migration 20261123000100 aynı sırayı kopyalar.
export function customerCodeCandidates(legalName) {
 const words=nameWords(legalName), letters=words.join('');
 if(letters.length<3) return [];
 const list=[letters.slice(0,3)];
 if(words.length>=3) list.push(words[0][0]+words[1][0]+words[2][0]);
 if(words.length>=2){
  if(words[1].length>=2) list.push(words[0][0]+words[1].slice(0,2));
  if(words[0].length>=2) list.push(words[0].slice(0,2)+words[1][0]);
 }
 // İlk 20 harfle sınırlı (uzun unvanlarda aday sayısı makul kalır).
 const rest=[...letters.slice(1,20)], consonants=rest.filter(char=>!VOWELS.has(char));
 for(const pool of [consonants,rest]) for(let i=0;i<pool.length;i++) for(let j=i+1;j<pool.length;j++) list.push(letters[0]+pool[i]+pool[j]);
 return [...new Set(list)].filter(code=>PREFIX.test(code));
// customerCodeCandidates sonu.
}
// Unvandan ilk aday (boş olup olmadığına bakmaz); yeterli harf yoksa null. Ör. "Aselsan A.Ş." → ASE, "Şahin Öztürk Ltd. Şti." → SAH.
export const customerCodePrefix=legalName=>customerCodeCandidates(legalName)[0]??null;
// Ön ek doğrulaması (küçük harf büyütülür).
export function prefixValue(value) {
 // Metin ve biçim.
 const text=typeof value==='string'?value.trim().toUpperCase():value;
 if(typeof text!=='string' || !PREFIX.test(text)) throw bad('INVALID_CODE_PREFIX');
 // Ön ek.
 return text;
// prefixValue sonu.
}
// Müşteri kodu: üç harf, tekil (K-074).
export const formatCustomerCode=prefix=>prefix;
// Ödeme vadesi (gün): 0–365.
function paymentTermValue(value) {
 // Tam sayı ve aralık.
 if(!Number.isInteger(value) || value<0 || value>365) throw bad('INVALID_PAYMENT_TERM');
 // Değer.
 return value;
// paymentTermValue sonu.
}
// GET /customers sorgusu.
export function customerListQuery(query={}) {
 // İzinli parametreler.
 onlyQuery(query,['q','active','limit','offset']);
 // Süzgeç.
 return {q:searchText(query.q),active:activeFilter(query.active),...paging(query)};
// customerListQuery sonu.
}
// GET /customers/code-preview sorgusu: istenen kod ve/veya unvan (dolu kodda öneri unvandan).
export function codePreviewQuery(query={}) {
 // İzinli parametreler.
 onlyQuery(query,['prefix','legal_name']);
 // Unvan uzunluğu.
 if(query.legal_name!==undefined && [...query.legal_name].length>200) throw bad('INVALID_FILTER');
 // Ön ek verildiyse doğrulanır.
 return {prefix:query.prefix!==undefined && query.prefix.trim()?prefixValue(query.prefix):null,legalName:query.legal_name??''};
// codePreviewQuery sonu.
}
// POST /customers: yeni taraf (party) veya var olan taraf (party_id); ön ek isteğe bağlı (verilmezse unvandan).
export function customerCreateInput(body) {
 // İzinli alanlar.
 plainBody(body,['code_prefix','payment_term_days','party','party_id']);
 // Tam olarak biri.
 if((body.party===undefined)===(body.party_id===undefined)) throw bad('PARTY_REQUIRED');
 // Girdi.
 return {codePrefix:body.code_prefix===undefined||body.code_prefix===null||body.code_prefix===''?null:prefixValue(body.code_prefix),
  paymentTermDays:body.payment_term_days===undefined?30:paymentTermValue(body.payment_term_days),
  // Yeni taraf accounting kurallarıyla doğrulanır.
  ...(body.party!==undefined?{party:partyCreateInput(body.party)}:{partyId:bodyId(body.party_id,'INVALID_PARTY_ID')})};
// customerCreateInput sonu.
}
// POST /customers/:id/actions/update: müşteri sürümü + vade ve/veya taraf değişikliği (taraf kendi sürümüyle).
export function customerUpdateInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','payment_term_days','party']);
 // En az bir değişiklik.
 if(body.payment_term_days===undefined && body.party===undefined) throw bad('NO_CHANGES');
 // Girdi.
 return {version:versionValue(body.version),...(body.payment_term_days!==undefined?{paymentTermDays:paymentTermValue(body.payment_term_days)}:{}),
  ...(body.party!==undefined?{party:partyUpdateInput(body.party)}:{})};
// customerUpdateInput sonu.
}
// Şart kodu (büyük harfe çevrilir).
function requirementCode(value) {
 // Metin ve biçim.
 const text=typeof value==='string'?value.trim().toUpperCase():value;
 if(typeof text!=='string' || !REQUIREMENT_CODE.test(text)) throw bad('INVALID_REQUIREMENT_CODE');
 // Kod.
 return text;
// requirementCode sonu.
}
// GET /customer-requirements sorgusu.
export function requirementListQuery(query={}) {
 // İzinli parametreler.
 onlyQuery(query,['customer_id','active','limit','offset']);
 // Müşteri süzgeci.
 const customerId=query.customer_id===undefined?null:bodyId(query.customer_id,'INVALID_FILTER');
 // Süzgeç.
 return {customerId,active:activeFilter(query.active),...paging(query)};
// requirementListQuery sonu.
}
// POST /customer-requirements.
export function requirementCreateInput(body) {
 // İzinli alanlar.
 plainBody(body,['customer_id','code','description','required']);
 // Alanlar.
 return {customerId:bodyId(body.customer_id,'INVALID_CUSTOMER_ID'),code:requirementCode(body.code),
  description:requiredText(body.description,1000,'INVALID_DESCRIPTION',{multiline:true}),required:body.required===undefined?true:booleanValue(body.required,'INVALID_REQUIRED')};
// requirementCreateInput sonu.
}
// POST /customer-requirements/:id/actions/update (kod değişmez).
export function requirementUpdateInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','description','required','active']);
 // En az bir değişiklik.
 if(body.description===undefined && body.required===undefined && body.active===undefined) throw bad('NO_CHANGES');
 // Girdi.
 return {version:versionValue(body.version),...(body.description!==undefined?{description:requiredText(body.description,1000,'INVALID_DESCRIPTION',{multiline:true})}:{}),
  ...(body.required!==undefined?{required:booleanValue(body.required,'INVALID_REQUIRED')}:{}),...(body.active!==undefined?{active:booleanValue(body.active,'INVALID_ACTIVE')}:{})};
// requirementUpdateInput sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / girdi şeması (müşteri ve müşteri şartları).
 * Müşteri kodu (K-074, 23 Kasım 2026): 3 harf, tekil, 'ASE'; dolu kodda customerCodeCandidates sıradaki adayı verir. Unvandan
 * öneri yapar (Türkçe harfler çevrilir, sondaki A.Ş./Ltd./Şti. vb. ekler atlanır); kullanıcı ön eki değiştirebilir.
 * Müşteri oluşturma ya yeni taraf (party; accounting kurallarıyla doğrulanır) ya var olan party_id alır, ikisi birden değil.
 * Güncellemede müşteri sürümü ve taraf sürümü (party.version) ayrı ayrı gönderilir. Kodlar değişmez; bilinmeyen alan 400.
 */
