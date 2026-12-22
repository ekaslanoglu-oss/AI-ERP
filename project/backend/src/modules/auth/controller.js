// Kullanıcıyı API yanıtına uygun alanlarla biçimlendiren fonksiyon.
import { presentUser } from './presenter.js';
// Async route hatalarını Express hata işleyicisine iletir (core/http.js; eski içe aktarımlar için dışa da açılır).
import { asyncHandler } from '../../core/http.js';
export { asyncHandler };
// Oturum çerezi ayarları.
export function cookieOptions(production,crossSite=false) {
 // JavaScript okuyamaz; üretimde yalnız HTTPS; farklı sitedeyse SameSite=None, değilse Lax; tüm yollar.
 return {httpOnly:true,secure:production,sameSite:crossSite?'none':'lax',path:'/'};
// cookieOptions sonu.
}
// İstekteki Cookie başlığından oturum belirtecini okur.
export function readToken(req,name) {
 // Çerezler ';' ile bölünür, boşluk kırpılır, yalnız istenen addakiler alınır.
 const pieces=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
 // Hiç yoksa veya aynı adda birden çok çerez varsa (çerez enjeksiyonu şüphesi) belirteç yok sayılır.
 if(pieces.length!==1) return null;
 // 'ad=' kısmından sonraki değer alınır.
 const token=pieces[0].slice(name.length+1);
 // Yalnız 64 karakterlik onaltılık belirteç kabul edilir; diğerleri null.
 return /^[a-f0-9]{64}$/.test(token)?token:null;
// readToken sonu.
}
// HTTP isteklerini servis çağrılarına çeviren controller fonksiyonlarını üretir.
export function createAuthController(service,{production,crossSite}) {
 // Üretimde __Host- önekli çerez (Secure, Domain'siz, path=/ zorunlu); geliştirmede düz ad.
 const name=process.env.ERP_RECOVERY_WORKSPACE==='true'?'erp_recovery_workspace_session':production?'__Host-erp_session':'erp_session';
 // Çerez ayarları bir kez hesaplanır.
 const options=cookieOptions(production,crossSite);
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // POST /login: giriş yapar ve oturum çerezini yazar.
  login:asyncHandler(async(req,res)=>{
   // Gövde, istemci IP'si (imzalı proxy başlığından; yoksa Express) ve (varsa) eski belirteçle giriş denenir.
   const result=await service.login(req.body,req.clientIp??req.ip,readToken(req,name),req.requestId);
   // Yeni belirteç 8 saat geçerli çereze yazılır.
   res.cookie(name,result.token,{...options,maxAge:8*60*60*1000});
   // Belirteç gövdede dönmez; yalnız kullanıcı bilgisi.
   res.json({user:presentUser(result.user)});
  // login sonu.
  }),
  // POST /logout: oturumu iptal eder ve çerezi siler.
  logout:asyncHandler(async(req,res)=>{
   // Çerezdeki belirtecin oturumu DB'de iptal edilir.
   await service.logout(readToken(req,name),req.requestId);
   // Çerez silinir; 204 İçerik Yok döner.
   res.clearCookie(name,options); res.status(204).end();
  // logout sonu.
  }),
  // Oturum zorunlu route'lardan önce çalışan ara katman.
  authenticate:asyncHandler(async(req,_res,next)=>{
   // Geçerli oturumun kullanıcısı, rolleri ve izinleri req.auth'a konur; geçersizse 401.
   req.auth=await service.authenticate(readToken(req,name)); next();
  // authenticate sonu.
  }),
  // GET /me: oturumdaki kullanıcıyı döndürür.
  me:(req,res)=>res.json({user:presentUser(req.auth)}),
  // POST /password/change: oturumdaki kullanıcı kendi parolasını değiştirir; güncel kullanıcı bilgisi döner.
  changePassword:asyncHandler(async(req,res)=>{
   // Oturum, gövde, istemci IP'si ve istek kimliğiyle servis çağrılır.
   const user=await service.changePassword(req.auth,req.body,req.clientIp??req.ip,req.requestId);
   // Parola veya özet dönmez; yalnız kullanıcı bilgisi.
   res.json({user:presentUser(user)});
  // changePassword sonu.
  }),
  // GET /permissions: tüm izin kataloğunu döndürür.
  permissions:asyncHandler(async(_req,res)=>res.json({permissions:await service.permissionCatalog()})),
 // Controller nesnesi sonu.
 };
// createAuthController sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / controller (HTTP ↔ servis çevirisi).
 * Akış: routes → controller → service → repository. Controller iş kuralı içermez; isteği okur, servisi çağırır, yanıtı yazar.
 * Oturum çerezi: üretimde __Host-erp_session (Secure, Domain'siz, path=/ zorunlu; alt alan adından ezilemez), HttpOnly
 * (JavaScript okuyamaz, XSS ile çalınamaz), 8 saat ömürlü. Belirteç asla JSON gövdesinde dönmez.
 * readToken aynı adda birden çok çerez gelirse belirteci yok sayar (çerez enjeksiyonu/sabitleme koruması).
 * authenticate ara katmanı, oturum gerektiren her route'tan önce çalışıp req.auth'u (kullanıcı, roller, izinler) doldurur.
 * asyncHandler, Express 4'te async hataların hata işleyicisine ulaşmasını sağlar.
 */
