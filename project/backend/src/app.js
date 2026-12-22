import {status as managedHealth} from './modules/backups/managed-bridge.js';
// Auth route'larını kuran fonksiyon ve diğer modüllere açılan oturum/CSRF/izin ara katmanları.
import { buildAuthRouter, buildAuthenticator, buildRecoveryConfirmation, requestGuard, requirePermission } from './modules/auth/index.js';
// Denetim izi okuma route'larını kuran fonksiyon.
import {buildBackupRouter} from './modules/backups/index.js';
import { buildAuditRouter } from './modules/audit/index.js';
// Kullanıcı, rol ve izin yönetimi route'larını kuran fonksiyon.
import { buildUsersRouter } from './modules/users/index.js';
// Platform ayarları; şimdilik olay teslimleri (başarısız teslimler) route'ları.
import { buildSettingsRouter } from './modules/settings/index.js';
// Cari (accounting/parties) ve müşteri (sales/customers, customer-requirements) route'ları.
import { buildAccountingRouter } from './modules/accounting/index.js';
import { buildSalesRouter } from './modules/sales/index.js';
// Parça kartı ve iş emri route'ları (Adım 09).
import { buildProductionRouter } from './modules/production/index.js';
// Kalite (Adım 11): uygunsuzluk raporları.
import { buildQualityRouter } from './modules/quality/index.js';
// Tedarikçi (purchasing) ve dış proses gönderimi / GKK (external).
import { buildPurchasingRouter } from './modules/purchasing/index.js';
// Tezgâh bakımı (machines).
import { buildMachinesRouter } from './modules/machines/index.js';
import { buildExternalRouter } from './modules/external/index.js';
// Depo / stok.
import { buildStockRouter } from './modules/stock/index.js';
// İstemciye gösterilebilir ortak hata sınıfı (AuthError da bundan türer).
import { HttpError } from './core/http-error.js';
// Netlify imzalı proxy doğrulaması ve istemci IP'si.
import { proxySignatureGuard } from './core/proxy-signature.js';
// Express web çatısı.
import express from 'express';
// Farklı kökenden (frontend) gelen istekler için CORS ara katmanı.
import cors from 'cors';
// Her isteğe benzersiz kimlik üretmek için.
import { randomUUID } from 'node:crypto';
// Doğrulanmış ortam ayarları.
import { env } from './config/environment.js';
// DB bağlantısı, modeller ve sağlık kontrolleri.
import { sequelize, models, checkDatabase, checkReadiness } from './config/database-sequelize.js';
// 500 hatası için loga yazılabilecek güvenli teşhis alanları: hata sınıfı adı, SQLSTATE ve kısıt adı (biçimleri denetlenir; değer içermez).
export function errorDiagnostics(err) {
  // Sınıf adı yalnız harflerden oluşuyorsa (ör. SequelizeDatabaseError, TypeError, RangeError).
  const name = typeof err?.name === 'string' && /^[A-Za-z]{1,60}$/.test(err.name) ? err.name : 'Error';
  // PostgreSQL hata kodu ve kısıt adı (Sequelize hatasında original/parent içinde).
  const state = err?.original?.code ?? err?.parent?.code, constraint = err?.original?.constraint ?? err?.parent?.constraint;
  // Yalnız beklenen biçimdeki değerler eklenir.
  return { error: name, ...(typeof state === 'string' && /^[0-9A-Z]{5}$/.test(state) ? { sql_state: state } : {}),
    ...(typeof constraint === 'string' && /^[a-z0-9_]{1,63}$/.test(constraint) ? { constraint } : {}) };
// errorDiagnostics sonu.
}
// Sağlık kontrolünün sonucunu kısa süre saklar; aynı anda gelen çağrılar tek kontrolü bekler. Hata önbelleğe alınmaz.
export function cachedCheck(check, ttlMs = 5000) {
  // Son sonuç, alındığı zaman ve süren kontrol.
  let value = null, at = 0, pending = null;
  // Önbellekli kontrol fonksiyonu.
  return () => {
    // Süresi dolmamış sonuç varsa DB'ye gidilmez.
    if (value && Date.now() - at < ttlMs) return Promise.resolve(value);
    // Süren kontrol yoksa başlatılır; sonuç saklanır, bitince süren kontrol temizlenir.
    pending ??= Promise.resolve().then(check).then(result => { value = result; at = Date.now(); return result; }).finally(() => { pending = null; });
    // Süren kontrol döner.
    return pending;
  // Önbellekli kontrol sonu.
  };
// cachedCheck sonu.
}
// Uygulamayı kurar; testler DB kontrolünü ve auth/audit router'larını sahteleriyle veya test DB'siyle değiştirebilir.
export function createApp({ databaseCheck = checkDatabase, readinessCheck = checkReadiness, authRouter, auditRouter, usersRouter, settingsRouter, accountingRouter, salesRouter, productionRouter, qualityRouter, purchasingRouter, externalRouter, stockRouter, machinesRouter,
  // Proxy imza ayarı; testler kendi anahtarını verebilir. Anahtar yoksa imza istenmez (yerel/test).
  proxySigning = { secret: env.proxySigningSecret, siteOrigins: env.clientOrigins } } = {}) {
  // Yeni Express uygulaması.
  const app = express();
  // 'X-Powered-By: Express' başlığı gizlenir (sunucu teknolojisi sızmasın).
  app.disable('x-powered-by');
  // Önündeki proxy sayısı kadar X-Forwarded-For güvenilir sayılır (req.ip doğru olsun).
  app.set('trust proxy',env.trustProxy);
  // Tarayıcı içerik tipini tahmin etmesin (MIME sniffing koruması).
  app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');next();});
  // Her isteğe UUID verilir ve yanıt başlığına yazılır (hata takibi için).
  app.use((req, res, next) => { req.requestId = randomUUID(); res.set('X-Request-ID', req.requestId); next(); });
  // Yalnız izinli frontend kökenleri; çerez gönderimine izin; yalnız üç istek başlığına izin; tekrar yanıtı başlığı okunabilir.

app.use(cors({
  origin: env.clientOrigins,
  credentials: true,
  allowedHeaders: [
    'Content-Type',
    'X-ERP-Request',
    'Idempotency-Key'
  ],
  exposedHeaders: [
    'Idempotency-Replayed',
    'Content-Disposition'
  ]
}));

  // Canlılık yanıtı: süreç ayakta mı (DB'ye bakmaz); önbelleğe alınmaz.
  const live = (_req, res) => { res.set('Cache-Control', 'no-store'); res.json({ status: 'ok', service: 'erp-mes-backend' }); };
  // Eski canlılık adresi.
  app.get('/api/health', live);
  // Sürümlü canlılık adresi.
  app.get('/api/v1/health/live', live);
  // Public health only: no database names, job details or identity.
  app.get('/api/v1/health/maintenance',(req,res)=>{res.set('Cache-Control','no-store');res.json(managedHealth(req.query.id));});
  // DB'ye giden sağlık kontrolleri imzasız açıktır (Render kontrolleri); sık çağrılsa da DB'ye en çok 5 sn'de bir gidilir.
  const databaseHealth = cachedCheck(databaseCheck), readinessHealth = cachedCheck(readinessCheck);
  // DB bağlantı kontrolü: bağlıysa 200, değilse 503.
  app.get('/api/health/db', async (_req, res, next) => {
    // Kontrol yapılır ve sonuç döner.
    try { const db = await databaseHealth(); res.set('Cache-Control', 'no-store'); res.status(db.connected ? 200 : 503).json({ database: db }); }
    // Beklenmeyen hata genel hata işleyicisine gider.
    catch (error) { next(error); }
  // /api/health/db sonu.
  });
  // Hazırlık kontrolü: DB bağlı ve migration'lar tamamsa 200 (yük dengeleyici trafiği buna göre verir).
  app.get('/api/v1/health/ready', async (_req, res, next) => {
    // Hata genel işleyiciye gider.
    try {
      // DB ve migration durumu okunur; ikisi de tamamsa hazır.
      const db = await readinessHealth(); const ready = db.connected && db.migrationsReady;
      // Yanıt önbelleğe alınmaz.
      res.set('Cache-Control', 'no-store');
      // Hazırsa 200 'ok', değilse 503 'not_ready'.
      res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'not_ready', service: 'erp-mes-backend', database: db });
    // Hata yakalama.
    } catch (error) { next(error); }
  // /api/v1/health/ready sonu.
  });
  // Block new work during managed maintenance, including requests in other tabs.
  // The public maintenance health route above still responds without auth.
  app.use('/api',(_req,res,next)=>{
    const status=managedHealth();
    if(status.managed&&(status.busy||status.phase==='needs_operator'))return res.status(503).json({error:'ERP_MAINTENANCE'});
    next();
  });
  // Sağlık uçlarından sonraki bütün /api istekleri imzalı Netlify proxy'sinden gelmeli (production); req.clientIp burada belirlenir.
  app.use('/api', proxySignatureGuard(proxySigning));
  // JSON gövde ayrıştırıcı imza denetiminden SONRA: imzasız istek gövdesi okunmadan reddedilir. 1 MB üstü reddedilir.
  app.use(express.json({ limit: '1mb' }));
  // Test router'ı verilmişse o; değilse DB ve gizli anahtar varsa gerçek auth router kurulur, yoksa null.
  const auth = authRouter || (sequelize && env.authSecret ? buildAuthRouter({
    // DB bağlantısı, modeller, gizli anahtar, izinli kökenler,
    db:sequelize,models,secret:env.authSecret,origins:env.clientOrigins,
    // üretim modu (çerez adı/Secure) ve farklı site modu (SameSite=None).
    production:env.nodeEnv==='production',crossSite:env.sessionSameSite==='none',
  // buildAuthRouter çağrısı sonu.
  }) : null);
  // Auth hazırsa /api/v1/auth altına bağlanır.
  if(auth) app.use('/api/v1/auth',auth);
  // Değilse auth adresleri 503 'yapılandırılmadı' döner (sahte başarı yok).
  else app.use('/api/v1/auth',(_req,res)=>res.status(503).json({error:'AUTH_NOT_CONFIGURED'}));
  // Modül router'larının ortak bağımlılıkları (DB ve gizli anahtar varsa bir kez kurulur): auth route'larıyla aynı CSRF kuralı,
  // auth modülünün oturum doğrulaması, izin denetimi ve gizli anahtar (geçici parola parmak izi, atölye PIN deneme sınırı).
  const deps = sequelize && env.authSecret ? { db:sequelize, guard:requestGuard(env.clientOrigins), requirePermission, secret:env.authSecret,mailConfig:env.mail,
    confirmRecovery:buildRecoveryConfirmation({db:sequelize,models,secret:env.authSecret}),
    authenticate:buildAuthenticator({db:sequelize,models,secret:env.authSecret,production:env.nodeEnv==='production'}) } : null;
  // Modül route'ları: test router'ı verilmişse o; değilse yapılandırma varsa gerçek router; yoksa 503 (sahte başarı yok).
  for(const [path,given,build] of [['/api/v1/audit',auditRouter,buildAuditRouter],['/api/v1/users',usersRouter,buildUsersRouter],
    ['/api/v1/settings',settingsRouter,buildSettingsRouter],['/api/v1/accounting',accountingRouter,buildAccountingRouter],['/api/v1/sales',salesRouter,buildSalesRouter],
    ['/api/v1/production',productionRouter,buildProductionRouter],['/api/v1/quality',qualityRouter,buildQualityRouter],
    ['/api/v1/purchasing',purchasingRouter,buildPurchasingRouter],['/api/v1/external',externalRouter,buildExternalRouter],
    ['/api/v1/backups',null,buildBackupRouter],['/api/v1/stock',stockRouter,buildStockRouter],['/api/v1/machines',machinesRouter,buildMachinesRouter]]) {
    // Router (auth ara katmanlarıyla).
    const router = given || (deps ? build(deps) : null);
    // Bağlanır veya 503.
    app.use(path, router || ((_req,res)=>res.status(503).json({error:'AUTH_NOT_CONFIGURED'})));
  // Döngü sonu.
  }
  // Diğer ERP route'ları henüz uygulanmadı.
  app.use('/api', (_req, res) => res.status(501).json({ error: 'NOT_IMPLEMENTED', message: 'ERP modül endpointleri henüz uygulanmadı.' }));
  // Hiçbir route eşleşmezse 404.
  app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
  // Genel hata işleyici (Express 4 parametreli imzadan tanır).
  app.use((err, req, res, _next) => {
    // Yanıt zaten gönderilmeye başladıysa Express'in varsayılan işleyicisine bırakılır.
    if (res.headersSent) return _next(err);
    // Modül hataları (AuthError dahil) kendi HTTP koduyla döner.
    if(err instanceof HttpError) {
      // Hız sınırı hatasında istemciye 15 dk (900 sn) sonra tekrar denemesi söylenir.
      if(err.status===429) res.set('Retry-After','900');
      // Hata kodu ve istek kimliği döner.
      return res.status(err.status).json({error:err.code,requestId:req.requestId});
    // HttpError dalı sonu.
    }
    // Bozuk JSON mu, çok büyük gövde mi?
    const badJson = err.type === 'entity.parse.failed'; const tooLarge = err.type === 'entity.too.large';
    // Bozuk JSON 400, büyük gövde 413, diğer her şey 500.
    const status = badJson ? 400 : tooLarge ? 413 : 500;
    // Durumla eşleşen hata kodu.
    const code = badJson ? 'INVALID_JSON' : tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_SERVER_ERROR';
    // Error nesnesi SQL, URL veya parola taşıyabilir: mesaj, SQL, parametre ve istek gövdesi loglanmaz. Teşhis için yalnız güvenli
    // alanlar yazılır: hata sınıfı, PostgreSQL hata kodu (SQLSTATE), kısıt adı, yöntem ve yol (sorgu metni hariç).
    console.error(JSON.stringify({ level: 'error', code, requestId: req.requestId, ...errorDiagnostics(err), method: req.method,
      path: String(req.originalUrl ?? '').split('?')[0].slice(0, 200) }));
    // İstemciye yalnız hata kodu ve istek kimliği gider.
    res.status(status).json({ error: code, requestId: req.requestId });
  // Hata işleyici sonu.
  });
  // Kurulmuş uygulama döner.
  return app;
// createApp sonu.
}
// Varsayılan ayarlarla kurulmuş uygulama (server.js kullanır).
export const app = createApp();

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: HTTP uygulama kabuğu (Express) — tüm isteklerin geçtiği ortak boru hattı.
 * Sıra: güvenlik başlıkları → istek kimliği → CORS → sağlık uçları → Netlify imza denetimi → JSON ayrıştırma → modül
 * router'ları → 501/404 → hata işleyici. Sağlık uçları imzasız çalışır (Render kontrolleri için); imzasız istek gövdesi okunmaz.
 * Sağlık uçları: /api/health ve /api/v1/health/live süreç canlılığı; /api/health/db bağlantı; /api/v1/health/ready DB ve
 * migration hazırlığı (yük dengeleyici trafiği buna göre verir). DB'ye giden iki uç sonucu 5 sn önbellekte tutar.
 * Modüller buraya yalnız public index.js üzerinden bağlanır: auth, audit, users, settings, accounting, sales, production,
 * quality. Modül router'ları tek ortak bağımlılık setiyle (CSRF, oturum doğrulama, izin, gizli anahtar) kurulur. Uygulanmamış
 * tüm /api adresleri 501 döner: "sahte başarı dönme, PLANLANDI iş fail-closed" kuralı. Kullanıcı/rol tabloları genel CRUD
 * olarak açılmaz; users modülü yalnız izinli, idempotent ve audit'li komutlar sunar.
 * CORS: Idempotency-Key istek başlığına izin verilir (yerel geliştirmede farklı köken); canlıda Netlify proxy'si aynı kökendir.
 * Hata işleyici ham hatayı (SQL, adres, parola içerebilir) asla istemciye veya loga yazmaz; istemciye yalnız kod ve istek
 * kimliği döner, loga ayrıca hata sınıfı, SQLSTATE, kısıt adı, yöntem ve yol yazılır (teşhis için; değer içermez).
 * createApp bağımlılık enjeksiyonu alır; testler DB kontrolünü ve auth router'ı sahteleriyle değiştirebilir.
 */
