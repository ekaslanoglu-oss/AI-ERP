// Tarihleri ISO metnine çevirir.
const iso=value=>value instanceof Date?value.toISOString():value??null;
// Tarafı API yanıtına uygun alanlarla döndürür. Liste: yetkililer yok, şahıs kimlik no gizli. Ayrıntı: adres ve yetkililer.
export function presentParty(row,{detail=false}={}) {
 // Ortak alanlar; şahıs tarafın kimlik numarası (TCKN) yalnız ayrıntıda.
 const party={id:String(row.id),kind:row.kind,legal_name:row.legal_name,country_code:row.country_code,
  tax_id:detail||row.kind!=='individual'?row.tax_id??null:null,tax_office:row.tax_office??null,active:row.active===true,version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
 // Ayrıntıda alt listeler (yetkililer kişisel veridir).
 if(detail) Object.assign(party,{addresses:(row.addresses??[]).map(item=>({id:String(item.id),kind:item.kind,address:item.address,city:item.city,country_code:item.country_code})),
  contacts:(row.contacts??[]).map(item=>({id:String(item.id),name:item.name,email:item.email??null,phone:item.phone??null}))});
 // Yanıt.
 return party;
// presentParty sonu.
}
// Sayfalı liste yanıtı.
export const presentPartyPage=(page,filter)=>({items:page.items.map(row=>presentParty(row)),total:page.total,limit:filter.limit,offset:filter.offset});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / presenter (cari yanıt alan filtresi). Yanıta yalnız burada sayılan alanlar girer.
 * Kişisel veri: yetkili ad/e-posta/telefonu ve şahıs tarafın kimlik numarası (TCKN) listelerde yer almaz, yalnız ayrıntıda döner.
 * BIGINT kimlikler string, zamanlar ISO metnidir; version, istemcinin sonraki güncellemede göndermesi gereken sürümdür.
 */
