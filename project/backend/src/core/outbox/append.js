// Olay kimliği üretimi.
import { randomUUID } from 'node:crypto';
// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Etkin transaction zorunluluğu.
import { requireTransaction } from '../transaction.js';
// Hassas anahtar tanımı audit maskeleyicisiyle aynı.
import { isSensitiveKey } from '../audit/append.js';
// Uygulamanın abone kaydı ve ad biçimleri.
import { outboxRegistry,EVENT_NAME } from './registry.js';
// Payload en çok 64 KB (DB CHECK ile aynı).
const MAX_PAYLOAD_BYTES=64*1024;
// İç içe nesne derinliği sınırı.
const MAX_DEPTH=8;
// Nesne tipi: 'şema.tablo' (audit entity_type ile aynı biçim).
const AGGREGATE_TYPE=/^[a-z][a-z0-9_]*[.][a-z][a-z0-9_]*$/;
// Payload değerini JSON'a uygun hâle getirir; hassas anahtar görürse olayı reddeder (maskelemez).
export function eventPayloadValue(value,depth=0,path='payload') {
 // Derinlik sınırı.
 if(depth>MAX_DEPTH) throw new TypeError('Olay payload\'ı çok derin.');
 // Boş değer null.
 if(value===null || value===undefined) return null;
 // BIGINT hassasiyet kaybı olmadan metne.
 if(typeof value==='bigint') return value.toString();
 // Tarih ISO metnine.
 if(value instanceof Date) return value.toISOString();
 // Diziler eleman eleman.
 if(Array.isArray(value)) return value.map((item,index)=>eventPayloadValue(item,depth+1,path+'['+index+']'));
 // Nesneler: yalnız düz nesne.
 if(typeof value==='object') {
  // Model örneği, Map, Buffer vb. kabul edilmez.
  const prototype=Object.getPrototypeOf(value);
  if(prototype!==Object.prototype && prototype!==null) throw new TypeError('Olay payload\'ı düz nesne olmalı.');
  // Her alan: hassas ad varsa olay reddedilir (event-contract §9: payload parola/belirteç taşımaz).
  return Object.fromEntries(Object.entries(value).map(([key,item])=>{
   // Hassas anahtar: hata mesajında yalnız alan yolu (değer değil).
   if(isSensitiveKey(key)) throw new TypeError('Olay payload\'ı hassas alan içeremez: '+path+'.'+key);
   // Diğer alanlar özyinelemeli.
   return [key,eventPayloadValue(item,depth+1,path+'.'+key)];
  // Alan dönüşümü sonu.
  }));
 // Nesne dalı sonu.
 }
 // NaN/Infinity JSON'da temsil edilemez.
 if(typeof value==='number' && !Number.isFinite(value)) throw new TypeError('Olay payload\'ı sonlu sayı olmalı.');
 // Metin, sayı, mantıksal.
 if(['string','number','boolean'].includes(typeof value)) return value;
 // Fonksiyon, symbol vb.
 throw new TypeError('Olay payload\'ı JSON olmalı.');
// eventPayloadValue sonu.
}
// Payload JSON metni: kök düz nesne olmalı, en çok 64 KB.
export function eventPayloadJson(payload) {
 // Kök dizi/ilkel olamaz (DB CHECK: jsonb_typeof = 'object').
 if(!payload || typeof payload!=='object' || Array.isArray(payload)) throw new TypeError('Olay payload\'ı nesne olmalı.');
 // Dönüştürülmüş metin.
 const text=JSON.stringify(eventPayloadValue(payload));
 // Boyut sınırı.
 if(Buffer.byteLength(text)>MAX_PAYLOAD_BYTES) throw new RangeError('Olay payload\'ı 64 KB sınırını aşıyor.');
 // Metin.
 return text;
// eventPayloadJson sonu.
}
// Metin alanı doğrulayıcı.
function textValue(value,name,max,pattern) {
 // Sayı kimlikler metne çevrilir.
 const text=typeof value==='number'||typeof value==='bigint'?String(value):value;
 // Biçim/uzunluk uymazsa programlama hatası.
 if(typeof text!=='string' || !text.length || text.length>max || (pattern && !pattern.test(text))) throw new TypeError('Olay alanı geçersiz: '+name);
 // Metin.
 return text;
// textValue sonu.
}
// Tam sayı alan doğrulayıcı.
function integerValue(value,name,min,max) {
 // Aralık dışı veya tam sayı değilse hata.
 if(!Number.isInteger(value) || value<min || value>max) throw new TypeError('Olay alanı geçersiz: '+name);
 // Değer.
 return value;
// integerValue sonu.
}
// Olayı ve kayıtlı her abone için teslim satırını çağıranın transaction'ında yazar. {eventId, subscribers} döner.
export async function appendEvent(transaction,{eventName,schemaVersion=1,aggregateType,aggregateId,aggregateVersion,payload,correlationId,actorId=null},{registry=outboxRegistry}={}) {
 // Olay iş verisiyle aynı transaction'da yazılmak zorunda (AT02).
 requireTransaction(transaction);
 // Alanlar doğrulanır.
 const values={eventName:textValue(eventName,'eventName',100,EVENT_NAME),schemaVersion:integerValue(schemaVersion,'schemaVersion',1,1000),
  // Nesne tipi, kimliği ve sürümü.
  aggregateType:textValue(aggregateType,'aggregateType',100,AGGREGATE_TYPE),aggregateId:textValue(aggregateId,'aggregateId',100),
  aggregateVersion:integerValue(aggregateVersion,'aggregateVersion',0,2147483647),
  // İstek kimliği ve aktör (boş olabilir).
  correlationId:textValue(correlationId,'correlationId',100),actorId:actorId===null||actorId===undefined?null:textValue(actorId,'actorId',19,/^[1-9][0-9]*$/),
  // Payload metni (hassas anahtar varsa burada reddedilir).
  payload:eventPayloadJson(payload),eventId:randomUUID()};
 // Parametreli sorgu yardımcısı (çağıranın transaction'ı; ikinci havuz yok).
 const query=(sql,replacements)=>transaction.sequelize.query(sql,{transaction,type:QueryTypes.SELECT,replacements});
 // Olay eklenir. Satırlar: (1) sütunlar, (2) değerler, (3) dönüş.
 await query(`INSERT INTO core.outbox_events(created_by,event_id,event_name,schema_version,aggregate_type,aggregate_id,aggregate_version,payload,correlation_id,actor_id)
  VALUES(CAST(:actorId AS bigint),CAST(:eventId AS uuid),:eventName,:schemaVersion,:aggregateType,:aggregateId,:aggregateVersion,CAST(:payload AS jsonb),:correlationId,CAST(:actorId AS bigint))
  RETURNING id`,values);
 // Bu olayı dinleyen aboneler (yazma anındaki kayıt).
 const subscribers=registry.subscribersFor(values.eventName);
 // Her abone için bekleyen teslim satırı (hemen alınabilir).
 if(subscribers.length) await query(`INSERT INTO core.event_deliveries(created_by,updated_by,event_id,subscriber,status,next_attempt_at)
  SELECT CAST(:actorId AS bigint),CAST(:actorId AS bigint),CAST(:eventId AS uuid),s,'pending',now() FROM unnest(ARRAY[:subscribers]::text[]) AS s RETURNING id`,{...values,subscribers});
 // Olay kimliği ve teslim açılan aboneler.
 return {eventId:values.eventId,subscribers};
// appendEvent sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / outbox yazıcısı. İş verisi değiştiren servisler gecikebilen yan etkiler için bunu kullanır.
 * Kural: appendEvent transaction'sız çağrılamaz; olay ve teslim satırları iş verisi ve audit ile aynı transaction'dadır.
 * İş geri alınırsa olay da geri alınır (AT02); commit olursa kaybolmaz. Ayrı bir "dağıtım" adımı yoktur: teslim satırları
 * yazma anındaki abone kaydına göre açılır, yeni abone geçmiş olayları almaz.
 * Gizlilik: payload'da adı parola/belirteç/özet/PIN vb. olan alan varsa olay maskelenmez, reddedilir (TypeError); bu iş
 * transaction'ını da durdurur. Payload kök nesne, en çok 64 KB, yalnız JSON değerleri.
 * Stok, kalite hold ve sevk tutarlılığı outbox'a bırakılmaz; o etkiler iş transaction'ında doğrudan yapılır.
 */
