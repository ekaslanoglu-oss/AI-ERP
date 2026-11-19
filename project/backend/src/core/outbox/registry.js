// Abone adı: 'modül.amaç' biçimi (DB CHECK ile aynı), ör. 'stock.reserve-on-release'.
export const SUBSCRIBER_NAME=/^[a-z][a-z0-9_-]*([.][a-z0-9_-]+)+$/;
// Olay adı: 'modül.nesne.olay' (en az üç parça; DB CHECK ile aynı).
export const EVENT_NAME=/^[a-z][a-z0-9_]*([.][a-z][a-z0-9_]*){2,}$/;
// Yeni, boş bir abone kaydı oluşturur (uygulama tek kayıt kullanır; testler kendi kayıtlarını kurar).
export function createSubscriberRegistry() {
 // Abone adı → tanım.
 const subscribers=new Map();
 // Kayıt nesnesi.
 return Object.freeze({
  // Abone ekler. handle({event, transaction}) yalnız verilen transaction'la DB'ye yazar; dış gönderim yapmaz (B08).
  // ordered=true: aynı nesnenin (aggregate) daha eski olayı bu abone için 'done' olmadan yenisi alınmaz (B10).
  register({name,events,handle,ordered=true}) {
   // Ad biçimi ve uzunluğu.
   if(typeof name!=='string' || name.length>100 || !SUBSCRIBER_NAME.test(name)) throw new TypeError('Abone adı geçersiz.');
   // Aynı ad iki kez kaydedilemez (iki farklı etki aynı kanıtı paylaşmasın).
   if(subscribers.has(name)) throw new TypeError('Abone zaten kayıtlı: '+name);
   // En az bir olay adı, hepsi geçerli biçimde.
   if(!Array.isArray(events) || !events.length || events.some(event=>typeof event!=='string' || event.length>100 || !EVENT_NAME.test(event))) throw new TypeError('Abone olay listesi geçersiz.');
   // İşleyici fonksiyonu ve sıra bayrağı.
   if(typeof handle!=='function' || typeof ordered!=='boolean') throw new TypeError('Abone işleyicisi geçersiz.');
   // Değiştirilemez tanım saklanır.
   subscribers.set(name,Object.freeze({name,events:Object.freeze([...new Set(events)]),handle,ordered}));
  // register sonu.
  },
  // Olayı dinleyen abonelerin adları (sıralı; teslim satırları bu sırayla açılır).
  subscribersFor(eventName) {
   // Olay listesinde bu ad geçen aboneler.
   return [...subscribers.values()].filter(subscriber=>subscriber.events.includes(eventName)).map(subscriber=>subscriber.name).sort();
  // subscribersFor sonu.
  },
  // Ada göre abone tanımı (yoksa undefined).
  get:name=>subscribers.get(name),
  // Sırayı korumayan (ordered=false) abonelerin adları.
  unorderedNames:()=>[...subscribers.values()].filter(subscriber=>!subscriber.ordered).map(subscriber=>subscriber.name).sort(),
  // En az bir abone kayıtlı mı? (server.js abone yokken outbox çalıştırıcısını başlatmaz.)
  hasSubscribers:()=>subscribers.size>0,
 // Kayıt nesnesi sonu.
 });
// createSubscriberRegistry sonu.
}
// Uygulamanın tek abone kaydı. Modüller abonelerini başlangıçta buraya kaydeder (henüz gerçek abone yok).
export const outboxRegistry=createSubscriberRegistry();

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / outbox abone kaydı.
 * Hangi abonenin hangi olayları dinlediğini tutar. appendEvent, olay yazılırken bu kayıttaki her abone için aynı
 * transaction'da bir teslim satırı açar; sonradan eklenen abone geçmiş olayları kendiliğinden almaz (event-contract §9).
 * Kayıt koddadır ve süreç başlarken doldurulur; API ve ileride ayrı worker süreci aynı modül kayıtlarını kullanmalıdır.
 * Teslim satırı olup kayıtta bulunmayan abone (kaldırılmış/yeniden adlandırılmış) işlenmez; SUBSCRIBER_NOT_REGISTERED
 * hatasıyla yeniden denenir ve sonunda 'dead' olur, ekranda görünür.
 * İşleyici kuralı (B08): handle yalnız verilen transaction'la DB etkisi üretir; HTTP/SMTP/kuyruk çağrısı yapmaz.
 */
