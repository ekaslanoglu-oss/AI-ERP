// Olay yazıcısı (iş transaction'ında).
export { appendEvent } from './append.js';
// Abone kaydı.
export { outboxRegistry,createSubscriberRegistry } from './registry.js';
// Abonenin koduyla kaydedilecek hata sınıfı.
export { OutboxHandlerError } from './consumer.js';
// API sürecindeki çalıştırıcı.
export { createOutboxRunner } from './runner.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / outbox dış arayüzü.
 * Modüller olay yazmak için appendEvent'i, abone kaydetmek için outboxRegistry.register'ı buradan alır.
 * Teslim alma (dispatcher.js) ve işleme (consumer.js) iç ayrıntıdır; yalnız runner.js ve testler doğrudan kullanır.
 */
