// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı (Idempotency-Key + tek transaction + tekillik ihlali eşlemesi).
import { runCommand } from '../../core/command.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Girdi şeması.
import { companyProfileInput } from './company-profile.schemas.js';
// Profil alanları.
import { PROFILE_FIELDS } from './company-profile.repository.js';
// Tekillik ihlali → alan kodu.
const CONFLICTS=Object.freeze({company_bank_accounts_currency_unique:'DUPLICATE_CURRENCY',company_profile_pkey:'VERSION_CONFLICT'});
// Yanıt biçimi (profil yoksa item null).
export function presentCompanyProfile({profile,bankAccounts}) {
 if(!profile) return null;
 return {...Object.fromEntries(PROFILE_FIELDS.map(field=>[field,profile[field]??null])),version:profile.version,created_at:iso(profile.created_at),updated_at:iso(profile.updated_at),
  bank_accounts:bankAccounts.map(item=>({id:String(item.id),currency:item.currency,bank_name:item.bank_name,branch:item.branch??null,iban:item.iban}))};
}
// Firma profili servisi.
// staff: users modülünün personel okuyucusu (varsayılan sorumluların varlığı ve etkinliği).
export function createCompanyProfileService(repository,db,staff=null) {
 const transaction=work=>db.transaction(work);
 const audit=(tx,context,entry)=>appendAudit(tx,{...entry,actorId:context.actor.id,requestId:context.requestId});
 return {
  // Profil ve banka hesapları (yoksa item null).
  async get() {
   return {item:presentCompanyProfile(await transaction(t=>repository.getProfile(t)))};
  },
  // Profil oluşturur (version 0, profil yoksa) veya günceller; banka hesapları tam liste eşitlenir. Her değişiklik audit'lidir.
  async update(context,body) {
   const input=companyProfileInput(body);
   return runCommand(transaction,context,{name:'settings.company-profile.update',parts:{body:input},conflicts:CONFLICTS},async tx=>{
    const current=await repository.getProfile(tx,{lock:true});
    // Varsayılan sorumlular: personel var ve etkin olmalı (mevcut değer pasifleşmiş olsa da korunabilir).
    if(staff) for(const key of ['default_production_manager_id','default_quality_manager_id','default_planning_engineer_id'])
     await staff.check(tx,input.profile[key],current.profile?.[key]??null);
    let profileChanged=false;
    if(!current.profile) {
     if(input.version!==0) throw new HttpError(409,'VERSION_CONFLICT');
     await repository.insertProfile(input.profile,context.actor.id,tx);
     await audit(tx,context,{action:'settings.company-profile.created',entityType:'core.company_profile',entityId:'1',after:input.profile});
     profileChanged=true;
    } else {
     if(current.profile.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
     const before={},after={};
     for(const field of PROFILE_FIELDS) if((current.profile[field]??null)!==(input.profile[field]??null)){before[field]=current.profile[field]??null;after[field]=input.profile[field]??null;}
     if(Object.keys(after).length) {
      if(!await repository.updateProfile(input.profile,input.version,context.actor.id,tx)) throw new HttpError(409,'VERSION_CONFLICT');
      await audit(tx,context,{action:'settings.company-profile.updated',entityType:'core.company_profile',entityId:'1',before,after});
      profileChanged=true;
     }
    }
    const changes=await repository.syncBankAccounts(input.bankAccounts,context.actor.id,tx);
    if(changes.unknown) throw new HttpError(422,'UNKNOWN_BANK_ACCOUNT');
    for(const {id,...after} of changes.added) await audit(tx,context,{action:'settings.company-bank-account.added',entityType:'core.company_bank_accounts',entityId:id,after});
    for(const row of changes.changed) await audit(tx,context,{action:'settings.company-bank-account.updated',entityType:'core.company_bank_accounts',entityId:row.id,before:row.before,after:row.after});
    for(const {id,version:_version,...before} of changes.removed) await audit(tx,context,{action:'settings.company-bank-account.removed',entityType:'core.company_bank_accounts',entityId:id,before});
    // Yalnız banka hesabı değiştiyse de profil sürümü artar (eski ekran hesapları ezemesin).
    const bankChanged=changes.added.length+changes.changed.length+changes.removed.length>0;
    if(bankChanged && !profileChanged && !await repository.updateProfile(input.profile,input.version,context.actor.id,tx)) throw new HttpError(409,'VERSION_CONFLICT');
    return {status:200,body:{item:presentCompanyProfile(await repository.getProfile(tx))}};
   });
  },
 };
}
// Diğer modüller (sales) için salt okuma: çağıranın transaction'ında profil ve hesaplar.
export const createCompanyProfileReader=repository=>Object.freeze({get:transaction=>repository.getProfile(transaction)});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / firma profili servisi (Adım 08).
 * Profil tek satırdır. İlk kayıt version 0 ile yapılır; sonrakiler iyimser kilitlidir (409 VERSION_CONFLICT). Profil ve banka
 * hesabı değişikliklerinin her biri ayrı audit kaydıdır; yalnız hesap değişse de profil sürümü artar. Komut Idempotency-Key ister.
 * sales modülü teklifi gönderirken profili createCompanyProfileReader ile kendi transaction'ında okur ve teklife kopyalar.
 */
