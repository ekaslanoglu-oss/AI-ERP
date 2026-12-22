// Auth HTTP route'larını kuran fonksiyon.
import { createAuthRouter } from './routes.js';
// Oturum doğrulama ara katmanını üreten controller.
import { createAuthController } from './controller.js';
// DB erişim katmanını kuran fonksiyon.
import { createAuthRepository } from './repository.js';
// İş kurallarını içeren servis katmanını kuran fonksiyon.
import { createAuthService } from './service.js';
// Hata sınıfı dışa açılır (app.js hata işleyicisi kullanır).
export { AuthError } from './errors.js';
// İzin denetimi ara katmanı diğer modüllere açılır.
export { requirePermission } from './policies.js';
// Parola kuralı ve özetleme: users modülü geçici parola verirken auth ile aynı kuralı kullanır.
export { validPassword, hashPassword } from './password.js';
// E-posta normalleştirme kuralı (users modülü kullanıcı oluştururken aynı kuralı kullanır).
export { emailValue } from './schemas.js';
// Deneme sınırı (system.login_attempts): users modülünün atölye PIN'i terminal oturumu/IP başına sınır için kullanır.
export { createAttemptGuard } from './attempts.js';
// Katmanları birbirine bağlayıp hazır bir Express router döndürür: repository → service → router.
export function buildAuthRouter({db,models,secret,origins,production=false,crossSite=false}) {
 // Repository DB'yi, servis repository'yi, router servisi kullanır.
 return createAuthRouter(createAuthService(createAuthRepository(db,models),secret),{origins,production,crossSite});
// buildAuthRouter sonu.
}
// Diğer modüllerin route'ları için oturum doğrulama ara katmanı (req.auth'u doldurur; geçersizse 401).
export function buildAuthenticator({db,models,secret,production=false}) {
 // Auth route'larıyla aynı servis ve çerez adı kuralı kullanılır.
 return createAuthController(createAuthService(createAuthRepository(db,models),secret),{production}).authenticate;
// buildAuthenticator sonu.
}
// Diğer modüllerin route'ları için CSRF ara katmanı.
export { requestGuard } from './routes.js';
// İlk yönetici kurulumu (scripts/create-admin.js kullanır).
export { bootstrapAdmin } from './bootstrap.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / public arayüz (modülün tek giriş kapısı).
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden. Diğer modüller ve app.js auth'un iç dosyalarını
 * (repository, service) doğrudan import etmez; yalnız burada dışa açılanları kullanır.
 * buildAuthRouter katmanları birbirine bağlar (bağımlılık enjeksiyonu): repository(db, models) → service(repository, secret)
 * → router(service, origins). Bu sayede testler her katmanı ayrı ayrı veya sahte bağımlılıklarla kurabilir.
 * requirePermission, buildAuthenticator ve requestGuard diğer modüllerin route'larında izin, oturum ve CSRF denetimi için
 * kullanılan ortak araçlardır; böylece her modül auth kurallarını kopyalamadan aynı denetimi uygular.
 * validPassword, hashPassword ve emailValue users modülüne açılır: yönetici kullanıcı oluştururken veya geçici parola verirken
 * giriş ile birebir aynı e-posta ve parola kuralları uygulanır (kural kopyası yok).
 */

// Recovery password challenge reuses auth repository and distributed rate limits.
export function buildRecoveryConfirmation({db,models,secret}){
 const service=createAuthService(createAuthRepository(db,models),secret);
 return (req,jobId)=>service.confirmRecovery(req.auth,req.body?.password,req.clientIp||req.ip,req.requestId,jobId);
}
