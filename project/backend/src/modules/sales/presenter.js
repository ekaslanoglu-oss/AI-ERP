// Cari yanıt filtresi (accounting public index).
import { presentParty } from '../accounting/index.js';
// Tarihleri ISO metnine çevirir.
const iso=value=>value instanceof Date?value.toISOString():value??null;
// Birleşik satırdaki taraf özet alanları → taraf satırı.
const joinedParty=row=>({id:row.party_id,kind:row.party_kind,legal_name:row.party_legal_name,country_code:row.party_country_code,tax_id:row.party_tax_id,tax_office:row.party_tax_office??null,
 active:row.party_active,version:row.party_version,created_at:row.party_created_at,updated_at:row.party_updated_at});
// Şartı yanıt alanlarıyla döndürür.
export const presentRequirement=row=>({id:String(row.id),customer_id:String(row.customer_id),code:row.code,description:row.description,required:row.required===true,
 active:row.active===true,version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at)});
// Müşteriyi döndürür. Ayrıntıda taraf adres/yetkilileriyle (partyDetail) ve şartlarla gelir.
export function presentCustomer(row,{partyDetail=null,requirements=null}={}) {
 // Profil alanları ve taraf (listede özet; yetkililer yok, şahıs kimlik no gizli).
 const customer={id:String(row.id),code:row.code,payment_term_days:row.payment_term_days,version:row.version,requirement_count:row.requirement_count??0,
  created_at:iso(row.created_at),updated_at:iso(row.updated_at),party:partyDetail?presentParty(partyDetail,{detail:true}):presentParty(joinedParty(row))};
 // Ayrıntıda şartlar.
 if(requirements) customer.requirements=requirements.map(presentRequirement);
 // Yanıt.
 return customer;
// presentCustomer sonu.
}
// Sayfalı liste yanıtı.
export const presentPage=(page,present,filter)=>({items:page.items.map(present),total:page.total,limit:filter.limit,offset:filter.offset});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / presenter. Müşteri yanıtındaki taraf alanları accounting presenter'ından geçer; böylece kişisel
 * veri kuralı (listede yetkili ve şahıs kimlik no yok) iki modülde aynıdır. party.version, taraf güncellemesinde gönderilir.
 */
