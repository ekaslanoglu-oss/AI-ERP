// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Bir olayın gerçekleşmesini Promise ile beklemek için.
import { once } from 'node:events';
// Test edilecek uygulama fabrikası.
import { createApp } from '../../src/app.js';
// Uygulamayı rastgele boş portta başlatır, test sonunda kapatır ve adresini döndürür.
async function serve(t, dependencies) {
  // Port 0 = işletim sistemi boş port seçer; dinlemeye başlaması beklenir.
  // Proxy imzası kapalı: sonuç yerel .env'deki PROXY_SIGNING_SECRET'a bağlı olmasın (imza testi proxy-signature.test.js'te).
  const server = createApp({ proxySigning: { secret: null, siteOrigins: [] }, ...dependencies }).listen(0, '127.0.0.1'); await once(server, 'listening');
  // Test bitince sunucu ve tüm bağlantılar kapatılır.
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections?.(); }));
  // Temel adres döner.
  return `http://127.0.0.1:${server.address().port}`;
// serve sonu.
}
// Test: canlılık DB hazır olduğunu iddia etmez; eski adresler çalışmaya devam eder.
test('Liveness does not claim database readiness; existing URLs remain', async t => {
  // DB yapılandırılmamış gibi davranan sahte kontrollerle sunucu başlatılır.
  const base = await serve(t, { databaseCheck: async () => ({ configured: false, connected: false }),
    // Hazırlık kontrolü de "hazır değil" döner.
    readinessCheck: async () => ({ configured: false, connected: false, migrationsReady: false }) });
  // Her iki canlılık adresi için:
  for (const route of ['/api/health', '/api/v1/health/live']) {
    // 200 dönmeli ve önbelleğe alınmamalı.
    const r = await fetch(base + route); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store');
  // Döngü sonu.
  }
  // DB bağlı değilken DB kontrolü 503 dönmeli.
  assert.equal((await fetch(base + '/api/health/db')).status, 503);
  // Hazırlık kontrolü 503 dönmeli.
  assert.equal((await fetch(base + '/api/v1/health/ready')).status, 503);
  // Uygulanmamış ERP modülü adresi 501 dönmeli (sahte başarı yok). users/settings/accounting/sales router'ları kurulu olduğu için
  // henüz router'ı olmayan bir modül (planning) denenir.
  assert.equal((await fetch(base + '/api/v1/planning/schedules')).status, 501);
// Test sonu.
});
// Test: hazır olmak için hem bağlantı hem migration gerekir.
test('Readiness requires both connection and migration', async t => {
  // Her şey hazır gibi davranan sahte kontrol.
  const base = await serve(t, { readinessCheck: async () => ({ connected: true, migrationsReady: true, configured: true }) });
  // 200 dönmeli.
  assert.equal((await fetch(base + '/api/v1/health/ready')).status, 200);
// Test sonu.
});
// Test: Express 4'te async hatalar yakalanır; yanıt DB hata ayrıntısını sızdırmaz.
test('Express 4 async errors are caught; response does not leak a database error', async t => {
  // Parola içeren hata fırlatan sahte DB kontrolü.
  const base = await serve(t, { databaseCheck: async () => { throw new Error('postgresql://secret:password@host/private'); } });
  // İstek atılır, gövde okunur.
  const r = await fetch(base + '/api/health/db'); const body = await r.json();
  // 500, genel hata kodu ve istek kimliği dönmeli.
  assert.equal(r.status, 500); assert.equal(body.error, 'INTERNAL_SERVER_ERROR'); assert.ok(body.requestId);
  // Yanıtta parola geçmemeli.
  assert.ok(!JSON.stringify(body).includes('password'));
// Test sonu.
});
// Test: bozuk JSON 400, çok büyük gövde 413 döner.
test('Invalid JSON and oversized input receive correct HTTP statuses', async t => {
  // Varsayılan bağımlılıklarla sunucu.
  const base = await serve(t, {});
  // Verilen gövdeyle JSON POST isteği ayarları üretir.
  const options = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  // Bozuk JSON → 400.
  assert.equal((await fetch(base + '/api/v1/test', options('{broken'))).status, 400);
  // 1 MB'tan büyük gövde → 413.
  assert.equal((await fetch(base + '/api/v1/test', options(JSON.stringify({ data: 'x'.repeat(1024 * 1024) })))).status, 413);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / HTTP birim testleri (npm test; gerçek sunucu, sahte DB).
 * app.js'in HTTP davranışını gerçek bir portta doğrular: canlılık uçlarının DB'den bağımsız 200 dönmesi, DB ve hazırlık
 * uçlarının bağlantı/migration yokken 503 dönmesi, uygulanmamış ERP adreslerinin 501 dönmesi (sahte başarı yok),
 * async hataların yakalanıp ayrıntı sızdırmadan 500 dönmesi, bozuk JSON'un 400 ve 1 MB üstü gövdenin 413 alması.
 * createApp'e sahte bağımlılık verilerek DB olmadan çalışır.
 */
