// Auth route'larını kuran fonksiyon ve diğer modüllere açılan oturum/CSRF/izin ara katmanları.
import { buildAuthRouter, buildAuthenticator, requestGuard, requirePermission } from './modules/auth/index.js';
// Denetim izi okuma route'larını kuran fonksiyon.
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
// Uygulamayı kurar; testler DB kontrolünü ve auth/audit router'larını sahteleriyle veya test DB'siyle değiştirebilir.
export function createApp({ databaseCheck = checkDatabase, readinessCheck = checkReadiness, authRouter, auditRouter, usersRouter, settingsRouter, accountingRouter, salesRouter, productionRouter, qualityRouter,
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
  app.use(cors({ origin: env.clientOrigins, credentials:true, allowedHeaders:['Content-Type','X-ERP-Request','Idempotency-Key'], exposedHeaders:['Idempotency-Replayed'] }));
  // JSON gövde ayrıştırıcı; 1 MB üstü reddedilir.
  app.use(express.json({ limit: '1mb' }));
  // Canlılık yanıtı: süreç ayakta mı (DB'ye bakmaz); önbelleğe alınmaz.
  const live = (_req, res) => { res.set('Cache-Control', 'no-store'); res.json({ status: 'ok', service: 'erp-mes-backend' }); };
  // Eski canlılık adresi.
  app.get('/api/health', live);
  // Sürümlü canlılık adresi.
  app.get('/api/v1/health/live', live);
  // DB bağlantı kontrolü: bağlıysa 200, değilse 503.
  app.get('/api/health/db', async (_req, res, next) => {
    // Kontrol yapılır ve sonuç döner.
    try { const db = await databaseCheck(); res.set('Cache-Control', 'no-store'); res.status(db.connected ? 200 : 503).json({ database: db }); }
    // Beklenmeyen hata genel hata işleyicisine gider.
    catch (error) { next(error); }
  // /api/health/db sonu.
  });
  // Hazırlık kontrolü: DB bağlı ve migration'lar tamamsa 200 (yük dengeleyici trafiği buna göre verir).
  app.get('/api/v1/health/ready', async (_req, res, next) => {
    // Hata genel işleyiciye gider.
    try {
      // DB ve migration durumu okunur; ikisi de tamamsa hazır.
      const db = await readinessCheck(); const ready = db.connected && db.migrationsReady;
      // Yanıt önbelleğe alınmaz.
      res.set('Cache-Control', 'no-store');
      // Hazırsa 200 'ok', değilse 503 'not_ready'.
      res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'not_ready', service: 'erp-mes-backend', database: db });
    // Hata yakalama.
    } catch (error) { next(error); }
  // /api/v1/health/ready sonu.
  });
  // Sağlık uçlarından sonraki bütün /api istekleri imzalı Netlify proxy'sinden gelmeli (production); req.clientIp burada belirlenir.
  app.use('/api', proxySignatureGuard(proxySigning));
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
  // Test router'ı verilmişse o; değilse DB ve gizli anahtar varsa gerçek audit router (auth ara katmanlarıyla) kurulur.
  const audit = auditRouter || (sequelize && env.authSecret ? buildAuditRouter({
    // DB bağlantısı ve auth route'larıyla aynı CSRF kuralı.
    db:sequelize,guard:requestGuard(env.clientOrigins),requirePermission,
    // Oturum doğrulaması auth modülünün kuralıyla yapılır.
    authenticate:buildAuthenticator({db:sequelize,models,secret:env.authSecret,production:env.nodeEnv==='production'}),
  // buildAuditRouter çağrısı sonu.
  }) : null);
  // Audit hazırsa /api/v1/audit altına bağlanır; değilse auth gibi 503 döner (sahte başarı yok).
  if(audit) app.use('/api/v1/audit',audit);
  // Yapılandırılmamış durum.
  else app.use('/api/v1/audit',(_req,res)=>res.status(503).json({error:'AUTH_NOT_CONFIGURED'}));
  // Test router'ı verilmişse o; değilse DB ve gizli anahtar varsa gerçek users router (auth ara katmanlarıyla) kurulur.
  const users = usersRouter || (sequelize && env.authSecret ? buildUsersRouter({
    // DB bağlantısı, geçici parola parmak izi anahtarı ve auth route'larıyla aynı CSRF kuralı.
    db:sequelize,secret:env.authSecret,guard:requestGuard(env.clientOrigins),requirePermission,
    // Oturum doğrulaması auth modülünün kuralıyla yapılır.
    authenticate:buildAuthenticator({db:sequelize,models,secret:env.authSecret,production:env.nodeEnv==='production'}),
  // buildUsersRouter çağrısı sonu.
  }) : null);
  // Users hazırsa /api/v1/users altına bağlanır; değilse 503 (sahte başarı yok).
  if(users) app.use('/api/v1/users',users);
  // Yapılandırılmamış durum.
  else app.use('/api/v1/users',(_req,res)=>res.status(503).json({error:'AUTH_NOT_CONFIGURED'}));
  // Test router'ı verilmişse o; değilse DB ve gizli anahtar varsa gerçek settings router (auth ara katmanlarıyla) kurulur.
  const settingsApi = settingsRouter || (sequelize && env.authSecret ? buildSettingsRouter({
    // DB bağlantısı ve auth route'larıyla aynı CSRF kuralı.
    db:sequelize,guard:requestGuard(env.clientOrigins),requirePermission,
    // Oturum doğrulaması auth modülünün kuralıyla yapılır.
    authenticate:buildAuthenticator({db:sequelize,models,secret:env.authSecret,production:env.nodeEnv==='production'}),
  // buildSettingsRouter çağrısı sonu.
  }) : null);
  // Settings hazırsa /api/v1/settings altına bağlanır; değilse 503 (sahte başarı yok).
  if(settingsApi) app.use('/api/v1/settings',settingsApi);
  // Yapılandırılmamış durum.
  else app.use('/api/v1/settings',(_req,res)=>res.status(503).json({error:'AUTH_NOT_CONFIGURED'}));
  // Cari ve satış route'ları: test router'ı verilmişse o; değilse DB ve gizli anahtar varsa gerçek router; yoksa 503.
  for(const [path,given,build] of [['/api/v1/accounting',accountingRouter,buildAccountingRouter],['/api/v1/sales',salesRouter,buildSalesRouter],
    ['/api/v1/production',productionRouter,buildProductionRouter],['/api/v1/quality',qualityRouter,buildQualityRouter]]) {
    // Router (auth ara katmanlarıyla).
    const router = given || (sequelize && env.authSecret ? build({db:sequelize,guard:requestGuard(env.clientOrigins),requirePermission,
      // Oturum doğrulaması auth modülünün kuralıyla.
      authenticate:buildAuthenticator({db:sequelize,models,secret:env.authSecret,production:env.nodeEnv==='production'})}) : null);
    // Bağlanır veya 503 (sahte başarı yok).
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
    // Error nesnesi SQL, URL veya parola taşıyabilir. Ham hata/istek gövdesi loglanmaz.
    console.error(JSON.stringify({ level: 'error', code, requestId: req.requestId }));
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
 * Sıra: güvenlik başlıkları → istek kimliği → CORS → JSON ayrıştırma → sağlık uçları → Netlify imza denetimi → modül
 * router'ları → 501/404 → hata işleyici. Sağlık uçları imzasız çalışır (Render kontrolleri için).
 * Sağlık uçları: /api/health ve /api/v1/health/live süreç canlılığı; /api/health/db bağlantı; /api/v1/health/ready DB ve
 * migration hazırlığı (yük dengeleyici trafiği buna göre verir).
 * Modüller buraya yalnız public index.js üzerinden bağlanır (şu an auth, audit, users, settings/failed-deliveries,
 * accounting/parties, sales/customers, customer-requirements, quotes, orders ve production/parts, work-orders). Uygulanmamış tüm /api adresleri 501
 * döner: "sahte başarı dönme, PLANLANDI iş fail-closed" kuralı. Kullanıcı/rol tabloları genel CRUD olarak açılmaz; users
 * modülü yalnız izinli, idempotent ve audit'li komutlar sunar.
 * CORS: Idempotency-Key istek başlığına izin verilir (yerel geliştirmede farklı köken); canlıda Netlify proxy'si aynı kökendir.
 * Hata işleyici ham hatayı (SQL, adres, parola içerebilir) asla istemciye veya loga yazmaz; yalnız kod ve istek kimliği döner.
 * createApp bağımlılık enjeksiyonu alır; testler DB kontrolünü ve auth router'ı sahteleriyle değiştirebilir.
 */
