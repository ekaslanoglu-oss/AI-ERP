// Ortak girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText } from '../../core/validation.js';
// Teklifte kullanılabilen para birimleri (sales ile aynı liste).
export const CURRENCIES=Object.freeze(['TRY','USD','EUR']);
// BIGINT kimlik metni.
const ID=/^[1-9][0-9]{0,17}$/;
// E-posta ve telefon biçimleri (accounting yetkilileriyle aynı).
const EMAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE=/^[+0-9() -]{3,30}$/;
// Takvim tarihi (YYYY-MM-DD).
const DATE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
// IBAN: ülke + kontrol hanesi + 11–30 hesap karakteri; boşluklar atılır, mod-97 = 1 olmalı (ISO 13616).
export function ibanValue(value) {
 if(typeof value!=='string') throw bad('INVALID_IBAN');
 const iban=value.replace(/\s+/g,'').toUpperCase();
 if(!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('TR') && iban.length!==26)) throw bad('INVALID_IBAN');
 // İlk dört karakter sona alınır, harfler sayıya çevrilir (A=10 … Z=35), parça parça mod 97 alınır.
 const digits=(iban.slice(4)+iban.slice(0,4)).replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 if(remainder!==1) throw bad('INVALID_IBAN');
 return iban;
}
// Takvim tarihi doğrulaması (gerçek gün olmalı).
function dateValue(value,code) {
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !DATE.test(value)) throw bad(code);
 const date=new Date(value+'T00:00:00Z');
 if(Number.isNaN(date.getTime()) || date.toISOString().slice(0,10)!==value) throw bad(code);
 return value;
}
// Personel kimliği (isteğe bağlı).
const staffId=value=>{
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !ID.test(value)) throw bad('INVALID_STAFF');
 return value;
};
// Tek banka hesabı.
function bankAccountValue(item) {
 plainBody(item,['id','currency','bank_name','branch','iban']);
 if(item.id!==undefined && (typeof item.id!=='string' || !ID.test(item.id))) throw bad('INVALID_BANK_ACCOUNT');
 if(!CURRENCIES.includes(item.currency)) throw bad('INVALID_BANK_ACCOUNT');
 return {id:item.id??null,currency:item.currency,bank_name:requiredText(item.bank_name,100,'INVALID_BANK_ACCOUNT'),
  branch:optionalText(item.branch,100,'INVALID_BANK_ACCOUNT'),iban:ibanValue(item.iban)};
}
// Firma profili güncelleme gövdesi: tam belge (bütün alanlar) + banka hesaplarının tam listesi. Profil yoksa version 0 ile oluşturulur.
export function companyProfileInput(body) {
 plainBody(body,['version','legal_name','short_name','address','tax_office','tax_id','email','phone','form_code','form_published_on','form_revision',
  'default_quote_notes','wo_form_code','wo_form_published_on','wo_form_revision','default_production_manager_id','default_quality_manager_id',
  'default_planning_engineer_id','order_form_code','order_form_published_on','order_form_revision','bank_accounts']);
 const email=optionalText(body.email,254,'INVALID_EMAIL'), phone=optionalText(body.phone,30,'INVALID_PHONE');
 if(email && !EMAIL.test(email)) throw bad('INVALID_EMAIL');
 if(phone && !PHONE.test(phone)) throw bad('INVALID_PHONE');
 const taxId=optionalText(body.tax_id,40,'INVALID_TAX_ID');
 const normalizedTaxId=taxId?taxId.replace(/[\s.-]/g,'').toUpperCase():null;
 if(normalizedTaxId!==null && !/^[A-Z0-9]{1,30}$/.test(normalizedTaxId)) throw bad('INVALID_TAX_ID');
 const accounts=body.bank_accounts??[];
 if(!Array.isArray(accounts) || accounts.length>CURRENCIES.length) throw bad('INVALID_BANK_ACCOUNT');
 const bankAccounts=accounts.map(bankAccountValue);
 const ids=bankAccounts.filter(item=>item.id).map(item=>item.id);
 if(new Set(ids).size!==ids.length) throw bad('INVALID_BANK_ACCOUNT');
 if(new Set(bankAccounts.map(item=>item.currency)).size!==bankAccounts.length) throw bad('DUPLICATE_CURRENCY');
 return {version:versionValue(body.version),
  profile:{legal_name:requiredText(body.legal_name,200,'INVALID_LEGAL_NAME'),short_name:requiredText(body.short_name,100,'INVALID_SHORT_NAME'),
   address:requiredText(body.address,500,'INVALID_ADDRESS',{multiline:true}),tax_office:optionalText(body.tax_office,100,'INVALID_TAX_OFFICE'),
   tax_id:normalizedTaxId,email:email?email.toLowerCase():null,phone,form_code:optionalText(body.form_code,30,'INVALID_FORM_CODE'),
   // İş emri formu (FRM-10) ve varsayılan sorumlular (personel kimliği; Adım 10).
   wo_form_code:optionalText(body.wo_form_code,30,'INVALID_FORM_CODE'),wo_form_published_on:dateValue(body.wo_form_published_on,'INVALID_FORM_DATE'),
   wo_form_revision:optionalText(body.wo_form_revision,30,'INVALID_FORM_REVISION'),
   // Sipariş formu (müşteriye sipariş onayı) doküman bilgileri.
   order_form_code:optionalText(body.order_form_code,30,'INVALID_FORM_CODE'),order_form_published_on:dateValue(body.order_form_published_on,'INVALID_FORM_DATE'),
   order_form_revision:optionalText(body.order_form_revision,30,'INVALID_FORM_REVISION'),
   default_production_manager_id:staffId(body.default_production_manager_id),default_quality_manager_id:staffId(body.default_quality_manager_id),
   default_planning_engineer_id:staffId(body.default_planning_engineer_id),
   form_published_on:dateValue(body.form_published_on,'INVALID_FORM_DATE'),form_revision:optionalText(body.form_revision,30,'INVALID_FORM_REVISION'),
   default_quote_notes:body.default_quote_notes===undefined||body.default_quote_notes===null||(typeof body.default_quote_notes==='string'&&!body.default_quote_notes.trim())
    ?null:requiredText(body.default_quote_notes,4000,'INVALID_NOTES',{multiline:true})},
  bankAccounts};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / firma profili girdi şeması (Adım 08).
 * Firma profili teklif çıktısındaki yüklenici bilgileridir (FRM-04). Güncelleme tam belgedir: gönderilmeyen isteğe bağlı alan
 * boşaltılır. Banka hesapları para birimi başına en çok bir tanedir ve tam liste olarak eşitlenir (id'li güncellenir, id'siz
 * eklenir, listede olmayan silinir). IBAN boşluksuz büyük harfe çevrilir ve mod-97 kontrolünden geçer; TR IBAN 26 karakterdir.
 */
