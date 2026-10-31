// Express'in route grubu sınıfı.
import { Router } from 'express';
// HTTP işleyicilerini üreten fonksiyon.
import { createAuthController } from './controller.js';
// İzin denetimi ara katmanı.
import { requirePermission } from './policies.js';
// HTTP kodlu hata sınıfı.
import { AuthError } from './errors.js';
// Özel header tüm çağrılarda zorunlu; mutasyon ayrıca güvenilir Origin ister. Diğer modüllerin route'ları da kullanır.
export function requestGuard(origins) {
 // Route'lardan önce çalışan CSRF ara katmanı.
 return (req,_res,next)=>{
  // İsteği gönderen sayfanın kökeni (tarayıcı ekler).
  const origin=req.get('Origin');
  // CORS ön kontrol (OPTIONS) istekleri hariç; X-ERP-Request: 1 başlığı yoksa reddedilir,
  // Origin gönderilmiş ama izinli listede değilse reddedilir,
  // GET/HEAD dışındaki (veri değiştiren) isteklerde Origin zorunlu ve izinli olmalı.
  if(req.method!=='OPTIONS' && (req.get('X-ERP-Request')!=='1' ||
    (origin && !origins.includes(origin)) ||
    (!['GET','HEAD'].includes(req.method) && !origins.includes(origin))))
    // Koşullardan biri sağlanmazsa CSRF şüphesiyle 403.
    return next(new AuthError(403,'CSRF_REJECTED'));
  // Kontrol geçti; devam.
  next();
 // CSRF ara katmanı sonu.
 };
// requestGuard sonu.
}
// /api/v1/auth altındaki route'ları kurar.
export function createAuthRouter(service,config) {
 // Yeni route grubu.
 const router=Router();
 // Servise bağlı controller fonksiyonları.
 const controller=createAuthController(service,config);
 // Auth yanıtları tarayıcı veya proxy tarafından önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // CSRF koruması.
 router.use(requestGuard(config.origins));
 // Giriş.
 router.post('/login',controller.login);
 // Çıkış.
 router.post('/logout',controller.logout); // Tekrar çağırmak güvenli.
 // Oturumdaki kullanıcı; önce oturum doğrulanır.
 router.get('/me',controller.authenticate,controller.me);
 // İzin kataloğu; oturum + system.permissions.read izni gerekir.
 router.get('/permissions',controller.authenticate,requirePermission('system.permissions.read'),controller.permissions);
 // GEÇİCİ: TRUST_PROXY_HOPS ölçümü; oturum + system.permissions.read gerekir. Karar sonrası kaldırılacak.
 router.get('/network-debug',controller.authenticate,requirePermission('system.permissions.read'),controller.networkDebug);
 // Hazır route grubu döner.
 return router;
// createAuthRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / route tanımları (HTTP yüzeyi): POST /login, POST /logout, GET /me, GET /permissions.
 * app.js bunu /api/v1/auth altına bağlar.
 * CSRF koruması: her istek X-ERP-Request: 1 özel başlığını taşımalıdır (tarayıcı bunu başka siteden önce CORS izni
 * almadan gönderemez); veri değiştiren isteklerde ayrıca Origin başlığı izinli frontend adreslerinden biri olmalıdır.
 * Çerez tabanlı oturumla birlikte bu, başka bir sitenin kullanıcı adına işlem yapmasını engeller.
 * Tüm auth yanıtları Cache-Control: no-store'dur (paylaşılan bilgisayarda/proxy'de oturum verisi önbelleğe girmez).
 * logout tekrar çağrılabilir (idempotent).
 */
