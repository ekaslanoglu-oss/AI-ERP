// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Komut çatısı ve kayıt yardımcıları.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Kayıt kimliği doğrulaması.
import { recordId } from '../../core/validation.js';
// Girdi doğrulayıcıları.
import { partyCreateInput,partyUpdateInput,partyListQuery,checkTaxRule } from './schemas.js';
// Yanıt alan filtreleri.
import { presentParty,presentPartyPage } from './presenter.js';
// Hassas okuma izi (core.access_logs; salt-ekleme).
import { appendAccess } from '../../core/audit/append.js';
// Tekillik kısıtı → hata kodu.
export const PARTY_CONFLICTS=Object.freeze({parties_country_tax_id_unique:'TAX_ID_TAKEN'});
// Şahıs (individual) tarafın kimlik numarası okunuyorsa hassas okuma kaydı yazar (KVKK izi; okuyan, kayıt, amaç ve zaman).
// Şirket vergi numarası kişisel veri değildir, yazılmaz. Sales müşteri ayrıntısı da bunu kullanır.
export async function logSensitiveRead(transaction,context,party,{resourceType,resourceId,purpose}) {
 if(party.kind!=='individual' || !party.tax_id) return;
 await appendAccess(transaction,{resourceType,resourceId:String(resourceId),purpose,userId:context.actor.id});
}
// Taraf alanları (audit ve karşılaştırma).
const PARTY_FIELDS=['kind','legal_name','country_code','tax_id','tax_office','active'];
// Çağıranın transaction'ında çalışan taraf işlemleri (accounting uçları ve müşteri oluşturma ortak kullanır).
export function createPartyOperations(repository) {
 // Audit: aktör ve istek kimliği bağlamdan.
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 // Adres/yetkili değişikliklerini audit'e yazar.
 async function auditChildren(transaction,context,partyId,kind,changes) {
  // Eylem ve tablo adı.
  const [action,entityType]=kind==='addresses'?['accounting.party-address','accounting.party_addresses']:['accounting.party-contact','accounting.party_contacts'];
  // Eklenen, güncellenen, silinen.
  for(const row of changes.added) {const {id,...after}=row;await audit(transaction,context,{action:action+'.added',entityType,entityId:id,after:{party_id:partyId,...after}});}
  for(const row of changes.updated) await audit(transaction,context,{action:action+'.updated',entityType,entityId:row.id,before:row.before,after:row.after});
  for(const row of changes.removed) {const {id,...before}=row;await audit(transaction,context,{action:action+'.removed',entityType,entityId:id,before:{party_id:partyId,...before}});}
 // auditChildren sonu.
 }
 // Alt listeyi eşitler; bilinmeyen satır kimliği 422.
 async function sync(transaction,context,partyId,kind,items) {
  // Eşitleme.
  const changes=await repository.syncChildren(kind,partyId,items,context.actor.id,transaction);
  // Bu tarafa ait olmayan id.
  if(changes.unknown) throw new HttpError(422,kind==='addresses'?'UNKNOWN_ADDRESS':'UNKNOWN_CONTACT');
  // Audit.
  await auditChildren(transaction,context,partyId,kind,changes);
  // Değişiklik sayısı.
  return changes.added.length+changes.updated.length+changes.removed.length;
 // sync sonu.
 }
 // İşlemler.
 return {
  // Kilitli veya kilitsiz taraf okuması.
  get:(transaction,id,options)=>repository.getParty(id,transaction,options),
  // Yeni taraf (doğrulanmış girdi); kimliği döner.
  async create(transaction,input,context) {
   // Ülke + vergi no tekil (yarışta DB kısıtı da korur).
   if(input.tax_id && await repository.taxIdTaken(input.country_code,input.tax_id,null,transaction)) throw new HttpError(409,'TAX_ID_TAKEN');
   // Taraf.
   const id=await repository.insertParty({...input,actorId:context.actor.id},transaction);
   // Audit.
   await audit(transaction,context,{action:'accounting.party.created',entityType:'accounting.parties',entityId:id,
    after:{kind:input.kind,legal_name:input.legal_name,country_code:input.country_code,tax_id:input.tax_id,tax_office:input.tax_office??null,active:true}});
   // Adres ve yetkililer.
   await sync(transaction,context,id,'addresses',input.addresses);await sync(transaction,context,id,'contacts',input.contacts);
   // Kimlik.
   return id;
  // create sonu.
  },
  // Taraf güncelleme (doğrulanmış girdi); {changed} döner. Satır kilitlenir, sürüm kontrol edilir.
  async update(transaction,id,input,context) {
   // Kilitli okuma ve sürüm.
   const current=found(await repository.getParty(id,transaction,{lock:true})); sameVersion(current,input.version);
   // Sonraki durum ve birleşik vergi kuralı.
   const next=Object.fromEntries(PARTY_FIELDS.map(key=>[key,input[key]!==undefined?input[key]:current[key]])); checkTaxRule(next);
   // Değişen alanlar.
   const fields={},before={},after={};
   for(const key of PARTY_FIELDS) if(next[key]!==current[key]){fields[key]=next[key];before[key]=current[key];after[key]=next[key];}
   // Vergi no veya ülke değiştiyse tekillik.
   if((fields.tax_id!==undefined || fields.country_code!==undefined) && next.tax_id && await repository.taxIdTaken(next.country_code,next.tax_id,id,transaction)) throw new HttpError(409,'TAX_ID_TAKEN');
   // Adres ülkesi verilmediyse tarafın ülkesi.
   let childChanges=0;
   if(input.addresses) childChanges+=await sync(transaction,context,id,'addresses',input.addresses.map(item=>({...item,country_code:item.country_code??next.country_code})));
   if(input.contacts) childChanges+=await sync(transaction,context,id,'contacts',input.contacts);
   // Hiçbir şey değişmediyse sürüm de değişmez.
   if(!Object.keys(fields).length && !childChanges) return {changed:false};
   // Taraf sürümü artar (yalnız liste değişse de).
   updated(await repository.updateParty(id,input.version,fields,context.actor.id,transaction));
   // Alan değişikliği audit'e.
   if(Object.keys(fields).length) await audit(transaction,context,{action:fields.active===false?'accounting.party.deactivated':fields.active===true?'accounting.party.reactivated':'accounting.party.updated',
    entityType:'accounting.parties',entityId:id,before,after});
   // Değişti.
   return {changed:true};
  // update sonu.
  },
 // İşlemler sonu.
 };
// createPartyOperations sonu.
}
// accounting HTTP servisi (cari uçları).
export function createAccountingService(repository) {
 // Ortak taraf işlemleri.
 const parties=createPartyOperations(repository);
 // Servis fonksiyonları.
 return {
  // GET /parties.
  async listParties(query) {
   // Süzgeç ve sayfa.
   const filter=partyListQuery(query);
   return presentPartyPage(await repository.transaction(t=>repository.listParties(filter,t)),filter);
  // listParties sonu.
  },
  // GET /parties/:id.
  async getParty(context,id) {
   // Kimlik ve kayıt.
   const value=recordId(id);
   return {item:presentParty(found(await repository.transaction(async t=>{
    const party=await repository.getParty(value,t);
    // Şahıs carinin kimlik numarası (TCKN) yalnız ayrıntıda görünür; bu okuma "Hassas okumalar"a (core.access_logs) yazılır.
    if(party) await logSensitiveRead(t,context,party,{resourceType:'accounting.parties',resourceId:party.id,purpose:'Cari ayrıntısı: şahıs kimlik numarası'});
    return party;
   })),{detail:true})};
  // getParty sonu.
  },
  // POST /parties.
  async createParty(context,body) {
   // Girdi.
   const input=partyCreateInput(body);
   // Komut.
   return runCommand(repository.transaction,context,{name:'accounting.parties.create',parts:{body:input},conflicts:PARTY_CONFLICTS},async transaction=>{
    // Taraf.
    const id=await parties.create(transaction,input,context);
    // 201.
    return {status:201,body:{item:presentParty(await repository.getParty(id,transaction),{detail:true})}};
   // Komut sonu.
   });
  // createParty sonu.
  },
  // POST /parties/:id/actions/update.
  async updateParty(context,id,body) {
   // Kimlik ve girdi.
   const targetId=recordId(id), input=partyUpdateInput(body);
   // Komut.
   return runCommand(repository.transaction,context,{name:'accounting.parties.update',parts:{id:targetId,body:input},conflicts:PARTY_CONFLICTS},async transaction=>{
    // Güncelleme.
    await parties.update(transaction,targetId,input,context);
    // Güncel taraf.
    return {status:200,body:{item:presentParty(await repository.getParty(targetId,transaction),{detail:true})}};
   // Komut sonu.
   });
  // updateParty sonu.
  },
 // Servis nesnesi sonu.
 };
// createAccountingService sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / servis (cari iş kuralları). Diğer kaynaklar (hesaplar, fişler, faturalar...) PLANLANDI.
 * createPartyOperations, çağıranın transaction'ında çalışan taraf işlemleridir; sales modülü müşteri oluştururken bunları
 * public index.js üzerinden kullanır (taraf + müşteri profili tek transaction).
 * Kurallar: ülke + vergi no tekil (409 TAX_ID_TAKEN; eşzamanlı yarışta DB kısıtı); TR vergi biçimi tür/ülke/vergi no birlikte
 * denetlenir; güncelleme kilitli okuma + sürüm (409 VERSION_CONFLICT); adres/yetkili listesi tam liste eşitlenir, başka
 * tarafın satır kimliği 422; değişiklik yoksa sürüm ve audit üretilmez. Her alan ve alt satır değişikliği audit'e yazılır.
 */
