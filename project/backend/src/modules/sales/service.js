// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Komut çatısı ve kayıt yardımcıları.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Kayıt kimliği doğrulaması.
import { recordId,bad } from '../../core/validation.js';
// Cari tekillik eşlemesi ve şahıs kimlik numarası için hassas okuma izi (accounting public index).
import { PARTY_CONFLICTS,logSensitiveRead } from '../accounting/index.js';
// Girdi doğrulayıcıları ve kod yardımcıları.
import { customerListQuery,codePreviewQuery,customerCreateInput,customerUpdateInput,requirementListQuery,requirementCreateInput,requirementUpdateInput,
 // Kod.
 customerCodePrefix,customerCodeCandidates } from './schemas.js';
// Yanıt filtreleri.
import { presentCustomer,presentRequirement,presentPage } from './presenter.js';
// Tekillik kısıtı → hata kodu (eşzamanlı yarışta).
const CUSTOMER_CONFLICTS=Object.freeze({...PARTY_CONFLICTS,customers_party_unique:'PARTY_ALREADY_CUSTOMER',customers_code_unique:'CUSTOMER_CODE_TAKEN'});
const REQUIREMENT_CONFLICTS=Object.freeze({customer_requirements_customer_code_unique:'REQUIREMENT_CODE_TAKEN'});
// Müşteri ve müşteri şartı iş kuralları. parties: accounting taraf işlemleri.
export function createSalesService(repository,{parties}) {
 // Audit: aktör ve istek kimliği bağlamdan.
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 // Müşteri ayrıntısı: profil + taraf (adres/yetkili) + şartlar.
 async function customerDetail(transaction,id) {
  // Profil.
  const row=found(await repository.getCustomer(id,transaction));
  // Taraf ve şartlar.
  const party=await parties.get(transaction,row.party_id), requirements=await repository.customerRequirements(id,transaction);
  // Yanıt.
  return presentCustomer(row,{partyDetail:party,requirements});
 // customerDetail sonu.
 }
 // Servis fonksiyonları.
 return {
  // GET /customers.
  async listCustomers(query) {
   // Süzgeç ve sayfa.
   const filter=customerListQuery(query);
   return presentPage(await repository.transaction(t=>repository.listCustomers(filter,t)),row=>presentCustomer(row),filter);
  // listCustomers sonu.
  },
  // GET /customers/:id. Şahıs müşterinin kimlik numarası (TCKN) okunuyorsa "Hassas okumalar"a yazılır (accounting kuralı).
  async getCustomer(context,id) {
   // Kimlik ve ayrıntı.
   const value=recordId(id);
   return {item:await repository.transaction(async t=>{
    const item=await customerDetail(t,value);
    await logSensitiveRead(t,context,item.party,{resourceType:'sales.customers',resourceId:item.id,purpose:'Müşteri ayrıntısı: şahıs kimlik numarası'});
    return item;
   })};
  // getCustomer sonu.
  },
  // GET /customers/code-preview (K-074): istenen kod (verilen veya unvanın ilk üç harfi) doluysa taken=true ve unvandan ilk boş
  // aday önerilir. Ön izlemedir; kesin denetim kayıt anında yapılır.
  async codePreview(query) {
   const {prefix,legalName}=codePreviewQuery(query), candidates=customerCodeCandidates(legalName);
   const requested=prefix??candidates[0]??null;
   if(!requested) return {prefix:null,code:null,requested:null,taken:false};
   return repository.transaction(async transaction=>{
    const taken=new Set(await repository.takenCustomerCodes([requested,...candidates],transaction));
    const code=taken.has(requested)?candidates.find(candidate=>!taken.has(candidate))??null:requested;
    return {prefix:code,code,requested,taken:taken.has(requested)};
   });
  // codePreview sonu.
  },
  // POST /customers: yeni veya var olan taraf + müşteri profili + kod + audit tek transaction.
  async createCustomer(context,body) {
   // Girdi; yeni tarafta ön ek önceden belirlenebilir olmalı.
   const input=customerCreateInput(body);
   if(input.party && !input.codePrefix && !customerCodePrefix(input.party.legal_name)) throw bad('CODE_PREFIX_REQUIRED');
   // Komut.
   return runCommand(repository.transaction,context,{name:'sales.customers.create',parts:{body:input},conflicts:CUSTOMER_CONFLICTS},async transaction=>{
    // Taraf: yeni oluşturulur veya var olan kilitlenip denetlenir.
    let partyId,legalName;
    if(input.party){partyId=await parties.create(transaction,input.party,context);legalName=input.party.legal_name;}
    else {
     // Var olan taraf (yoksa 422).
     const party=await parties.get(transaction,input.partyId,{lock:true}); if(!party) throw new HttpError(422,'UNKNOWN_PARTY');
     // Pasif tarafa müşteri profili açılmaz; tarafın zaten profili varsa 409.
     if(!party.active) throw new HttpError(422,'PARTY_INACTIVE');
     if(await repository.partyIsCustomer(party.id,transaction)) throw new HttpError(409,'PARTY_ALREADY_CUSTOMER');
     // Kimlik ve unvan.
     partyId=party.id;legalName=party.legal_name;
    // Taraf dalı sonu.
    }
    // Kod (K-074): tekil üç harf. Kod seçimi sıraya girer; verilen kod doluysa 409, verilmediyse unvandan ilk boş aday.
    await repository.lockCustomerCodes(transaction);
    let code=input.codePrefix;
    if(code){if((await repository.takenCustomerCodes([code],transaction)).length) throw new HttpError(409,'CUSTOMER_CODE_TAKEN');}
    else {
     const candidates=customerCodeCandidates(legalName), taken=new Set(await repository.takenCustomerCodes(candidates,transaction));
     code=candidates.find(candidate=>!taken.has(candidate)); if(!code) throw bad('CODE_PREFIX_REQUIRED');
    // Kod seçimi sonu.
    }
    // Profil.
    const id=await repository.insertCustomer({partyId,code,paymentTermDays:input.paymentTermDays,actorId:context.actor.id},transaction);
    // Audit.
    await audit(transaction,context,{action:'sales.customer.created',entityType:'sales.customers',entityId:id,after:{code,party_id:partyId,payment_term_days:input.paymentTermDays}});
    // 201 ve ayrıntı.
    return {status:201,body:{item:await customerDetail(transaction,id)}};
   // Komut sonu.
   });
  // createCustomer sonu.
  },
  // POST /customers/:id/actions/update: vade ve/veya taraf (unvan, vergi, etkinlik, adres, yetkili).
  async updateCustomer(context,id,body) {
   // Kimlik ve girdi.
   const targetId=recordId(id), input=customerUpdateInput(body);
   // Komut.
   return runCommand(repository.transaction,context,{name:'sales.customers.update',parts:{id:targetId,body:input},conflicts:CUSTOMER_CONFLICTS},async transaction=>{
    // Profil kilitlenir; müşteri sürümü.
    const current=found(await repository.getCustomer(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Taraf değişikliği (kendi sürümüyle; accounting kurallarıyla).
    const partyChanged=input.party?(await parties.update(transaction,current.party_id,input.party,context)).changed:false;
    // Vade değişikliği.
    const termChanged=input.paymentTermDays!==undefined && input.paymentTermDays!==current.payment_term_days;
    // Hiçbir şey değişmediyse sürüm değişmez.
    if(!partyChanged && !termChanged) return {status:200,body:{item:await customerDetail(transaction,targetId)}};
    // Müşteri sürümü artar (yalnız taraf değişse de; ekran tek sürümle çalışır).
    updated(await repository.updateCustomer(targetId,input.version,termChanged?{paymentTermDays:input.paymentTermDays}:{},context.actor.id,transaction));
    // Vade audit'i (taraf değişiklikleri accounting tarafında yazıldı).
    if(termChanged) await audit(transaction,context,{action:'sales.customer.updated',entityType:'sales.customers',entityId:targetId,
     before:{payment_term_days:current.payment_term_days},after:{payment_term_days:input.paymentTermDays}});
    // Güncel ayrıntı.
    return {status:200,body:{item:await customerDetail(transaction,targetId)}};
   // Komut sonu.
   });
  // updateCustomer sonu.
  },
  // GET /customer-requirements.
  async listRequirements(query) {
   // Süzgeç ve sayfa.
   const filter=requirementListQuery(query);
   return presentPage(await repository.transaction(t=>repository.listRequirements(filter,t)),presentRequirement,filter);
  // listRequirements sonu.
  },
  // GET /customer-requirements/:id.
  async getRequirement(id) {
   // Kimlik ve kayıt.
   const value=recordId(id); return {item:presentRequirement(found(await repository.transaction(t=>repository.getRequirement(value,t))))};
  // getRequirement sonu.
  },
  // POST /customer-requirements.
  async createRequirement(context,body) {
   // Girdi.
   const input=requirementCreateInput(body);
   // Komut.
   return runCommand(repository.transaction,context,{name:'sales.customer-requirements.create',parts:{body:input},conflicts:REQUIREMENT_CONFLICTS},async transaction=>{
    // Müşteri var olmalı.
    if(!await repository.getCustomer(input.customerId,transaction)) throw new HttpError(422,'UNKNOWN_CUSTOMER');
    // Aynı müşteride aynı kod olamaz.
    if(await repository.requirementCodeTaken(input.customerId,input.code,transaction)) throw new HttpError(409,'REQUIREMENT_CODE_TAKEN');
    // Şart.
    const id=await repository.insertRequirement({...input,actorId:context.actor.id},transaction);
    // Audit.
    await audit(transaction,context,{action:'sales.customer-requirement.created',entityType:'sales.customer_requirements',entityId:id,
     after:{customer_id:input.customerId,code:input.code,description:input.description,required:input.required,active:true}});
    // 201.
    return {status:201,body:{item:presentRequirement(await repository.getRequirement(id,transaction))}};
   // Komut sonu.
   });
  // createRequirement sonu.
  },
  // POST /customer-requirements/:id/actions/update.
  async updateRequirement(context,id,body) {
   // Kimlik ve girdi.
   const targetId=recordId(id), input=requirementUpdateInput(body);
   // Komut.
   return runCommand(repository.transaction,context,{name:'sales.customer-requirements.update',parts:{id:targetId,body:input}},async transaction=>{
    // Kilitli okuma ve sürüm.
    const current=found(await repository.getRequirement(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Değişen alanlar.
    const fields={},before={},after={};
    for(const key of ['description','required','active']) if(input[key]!==undefined && input[key]!==current[key]){fields[key]=input[key];before[key]=current[key];after[key]=input[key];}
    // Değişiklik yoksa kayıt aynen.
    if(!Object.keys(fields).length) return {status:200,body:{item:presentRequirement(current)}};
    // Güncelleme ve audit.
    updated(await repository.updateRequirement(targetId,input.version,fields,context.actor.id,transaction));
    await audit(transaction,context,{action:'sales.customer-requirement.updated',entityType:'sales.customer_requirements',entityId:targetId,before,after});
    // Güncel şart.
    return {status:200,body:{item:presentRequirement(await repository.getRequirement(targetId,transaction))}};
   // Komut sonu.
   });
  // updateRequirement sonu.
  },
 // Servis nesnesi sonu.
 };
// createSalesService sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / müşteri servisi: customers, customer-requirements (Adım 07). Teklif (quotes.service.js), sipariş
 * (orders.service.js) ve sevkiyat (shipments.js) ayrı dosyalardadır; iadeler returns.js dosyasındadır (K-115). Şahıs müşteri ayrıntısı hassas okuma izine yazılır.
 * Müşteri oluşturma tek transaction'dır: idempotency kaydı → taraf (accounting public işlemleri; yeni veya var olan, kilitli)
 * → profil → audit. Herhangi bir adım hata verirse taraf ve audit geri alınır.
 * Kod (K-074): tekil üç harf, 'ASE'; verilen kod doluysa 409 CUSTOMER_CODE_TAKEN; verilmezse unvandan ilk boş aday, yoksa 400 CODE_PREFIX_REQUIRED. Bir tarafın tek müşteri profili
 * olur (409 PARTY_ALREADY_CUSTOMER); pasif tarafa profil açılmaz (422 PARTY_INACTIVE).
 * Güncelleme: müşteri sürümü + taraf sürümü (party.version) ayrı kontrol edilir; taraf accounting tarafından başka uçtan
 * değiştirildiyse eski ekran onu ezemez. Pasife alma taraf üzerinden yapılır (party.active=false).
 * Şartlar silinmez, pasife alınır; kod müşteri içinde tekildir ve değişmez.
 */
