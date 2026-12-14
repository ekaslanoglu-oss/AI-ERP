// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak tanım listesi servisi ve alan ayrıştırıcıları.
import { createDefinitionService,text,choice,pattern } from '../../core/definitions.js';
// Kullanım değerleri.
import { ITEM_KIND_USAGES } from './stock.js';
// Stok türleri (stock.item_kinds, K-109): ad, kod ön eki (2–4 büyük harf; kart kodu PREFIX-0001), kullanım.
// Ön ek eklendikten sonra değişmez (verilmiş kart kodları ona bağlı). Sistem türleri (Hammadde, Kesici takım, Tutucu, Sarf) silinmez ve kullanımı değişmez;
// adı değiştirilebilir, pasife alınabilir. Kartı olan tür silinmez (FK → DEFINITION_IN_USE), pasife alınır; pasif türde yeni kart açılmaz.
export const buildItemKinds=db=>createDefinitionService(db,{name:'stock.item-kinds',action:'stock.item-kind',table:'stock.item_kinds',entityType:'stock.item_kinds',
 from:'stock.item_kinds t',order:'t.active DESC,t.is_system DESC,lower(t.name)',
 select:`t.id::text AS id,t.key,t.name,t.prefix,t.usage,t.is_system,t.active,t.version,(SELECT count(*)::int FROM stock.items i WHERE i.kind=t.key) AS item_count`,
 fields:{name:text(60,'INVALID_NAME'),prefix:pattern(/^[A-Z]{2,4}$/,'INVALID_PREFIX',{upper:true}),usage:choice(ITEM_KIND_USAGES,'INVALID_USAGE')},
 readOnlyFields:['prefix'],
 conflicts:{item_kinds_prefix_unique:'DUPLICATE_PREFIX',item_kinds_key_unique:'DUPLICATE_PREFIX',item_kinds_name_unique:'DUPLICATE_NAME'},
 check:async(_transaction,values,current)=>{if(current?.is_system && current.usage!==values.usage) throw new HttpError(422,'READ_ONLY_FIELD');},
 removable:async(_transaction,current)=>{if(current.is_system) throw new HttpError(422,'SYSTEM_DEFINITION');}});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / stok türleri tanım listesi (K-109). Ortak kalıp core/definitions.js: liste, ekle, güncelle (pasife alma dahil), kullanılmamış
 * türü silme, audit, idempotency, sürüm kilidi. Okuma stock.items.read, yazma stock.items.manage (routes.js).
 * Kullanım alanı davranışı belirler: raw_material (ölçü girişi, iş emri planında malzeme önerisi), tool (operasyon föyü takım listesi), other.
 */
