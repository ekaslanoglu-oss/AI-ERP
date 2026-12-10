// HMAC-SHA256 imza ve sabit süreli karşılaştırma.
import { createHmac,timingSafeEqual } from 'node:crypto';
// IP adresi biçim denetimi (4, 6 veya 0).
import { isIP } from 'node:net';
// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from './http-error.js';
// Saat farkı toleransı (saniye): Netlify ile Render saatleri arasındaki küçük kayma için.
const CLOCK_SKEW_SECONDS=30;
// base64url parçasını JSON nesnesine çevirir; bozuksa null.
function decodeJson(part) {
 // Çözülemeyen veya nesne olmayan değer null.
 try { const value=JSON.parse(Buffer.from(part,'base64url').toString('utf8')); return value&&typeof value==='object'?value:null; } catch { return null; }
// decodeJson sonu.
}
// Proxy imzasını (JWS, HS256) doğrular; {ok:true} veya {ok:false, reason} döner. issuer: 'netlify' (Netlify'ın x-nf-sign başlığı) veya
// 'cloudflare' (Cloudflare Pages Function'ın x-proxy-sign başlığı; frontend/functions/api/[[path]].js). Cloudflare imzası istemci IP'sini
// yükte taşır ({ok:true, ip}); imzalı olduğu için tarayıcı değiştiremez.
export function verifyNetlifySignature(token,{secret,siteOrigins,issuer='netlify',now=Date.now()}) {
 // Başlık yoksa veya aşırı uzunsa.
 if(typeof token!=='string' || !token.length || token.length>4096) return {ok:false,reason:'missing'};
 // JWS üç parçadır: başlık.yük.imza.
 const parts=token.split('.'); if(parts.length!==3 || parts.some(part=>!/^[A-Za-z0-9_-]+$/.test(part))) return {ok:false,reason:'format'};
 // Algoritma yalnız HS256 ('none' veya başka algoritma kabul edilmez).
 const header=decodeJson(parts[0]); if(header?.alg!=='HS256') return {ok:false,reason:'algorithm'};
 // Beklenen imza: gizli anahtarla başlık.yük üzerinden HMAC-SHA256.
 const expected=createHmac('sha256',secret).update(parts[0]+'.'+parts[1]).digest();
 // Gelen imza baytları.
 const actual=Buffer.from(parts[2],'base64url');
 // Uzunluk farklıysa veya sabit süreli karşılaştırma tutmazsa imza geçersiz.
 if(actual.length!==expected.length || !timingSafeEqual(actual,expected)) return {ok:false,reason:'signature'};
 // İmza doğru; yük alanları denetlenir.
 const payload=decodeJson(parts[1]); if(!payload) return {ok:false,reason:'payload'};
 // Yayıncı Netlify olmalı.
 if(payload.iss!==issuer) return {ok:false,reason:'issuer'};
 // Süre dolmamış olmalı (küçük saat toleransıyla).
 if(typeof payload.exp!=='number' || payload.exp*1000<now-CLOCK_SKEW_SECONDS*1000) return {ok:false,reason:'expired'};
 // İmzayı üreten site izinli frontend adreslerinden biri olmalı.
 let site; try { site=new URL(payload.site_url).origin; } catch { return {ok:false,reason:'site'}; }
 // Başka bir Netlify sitesinin imzası kabul edilmez.
 if(!siteOrigins.includes(site)) return {ok:false,reason:'site'};
 // Dağıtım bağlamı: imzada varsa yalnız canlı (production) dağıtım kabul edilir. Aynı sitenin deploy preview / branch deploy
 // kopyaları (değiştirilmiş frontend kodu çalıştırabilir) canlı backend'e imzalı istek atamaz. Alan yoksa (eski imza biçimi) geçer.
 if(payload.deploy_context!==undefined && payload.deploy_context!=='production') return {ok:false,reason:'context'};
 // Geçerli imza (Cloudflare: yükteki istemci IP'si de döner).
 return issuer==='cloudflare'?{ok:true,ip:typeof payload.ip==='string'?payload.ip:null}:{ok:true};
// verifyNetlifySignature sonu.
}
// Giriş sınırı için IP grubu: IPv4 aynen, IPv4-eşlemeli IPv6 IPv4'e, IPv6 ilk 64 bitine (/64) indirgenir.
export function ipBucket(ip) {
 // Metin değilse ortak 'unknown' grubu.
 if(typeof ip!=='string' || !ip) return 'unknown';
 // Bölge kimliği (%eth0) atılır.
 const address=ip.split('%')[0];
 // ::ffff:a.b.c.d biçimi IPv4 olarak sayılır.
 const mapped=/^::ffff:(\d{1,3}(\.\d{1,3}){3})$/i.exec(address); if(mapped) return mapped[1];
 // IPv4 aynen döner; IP olmayan değer olduğu gibi döner.
 if(isIP(address)!==6) return address;
 // Sondaki gömülü IPv4 (ör. ::1.2.3.4) iki onaltılık gruba çevrilir.
 const text=address.replace(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/,(_m,a,b,c,d)=>((+a<<8)|+b).toString(16)+':'+((+c<<8)|+d).toString(16));
 // '::' kısaltması sıfır gruplarla açılır (8 grup).
 const [head,tail]=text.split('::'); const left=head?head.split(':'):[], right=tail?tail.split(':'):[];
 // Kısaltma yoksa gruplar olduğu gibi; varsa aradaki eksik gruplar sıfır.
 const groups=text.includes('::')?[...left,...Array(8-left.length-right.length).fill('0'),...right]:left;
 // İlk 4 grup (64 bit) normalleştirilerek /64 grubu oluşturulur.
 return groups.slice(0,4).map(group=>parseInt(group,16).toString(16)).join(':')+'::/64';
// ipBucket sonu.
}
// /api isteklerinde Netlify imzasını zorunlu kılar ve req.clientIp'yi belirler.
export function proxySignatureGuard({secret,siteOrigins}) {
 // Route'lardan önce çalışan ara katman.
 return (req,_res,next)=>{
  // Anahtar yoksa (yerel geliştirme/test) imza istenmez; IP Express'in güven ayarından gelir.
  if(!secret){req.clientIp=req.ip;return next();}
  // İmza doğrulanır: Netlify başlığı varsa Netlify, yoksa Cloudflare Pages imzası (başlık ve yayıncı birbirine bağlı; karıştırılamaz).
  const netlify=req.get('x-nf-sign')!==undefined;
  const result=verifyNetlifySignature(netlify?req.get('x-nf-sign'):req.get('x-proxy-sign'),{secret,siteOrigins,issuer:netlify?'netlify':'cloudflare'});
  // Geçersizse yalnız neden kodu loglanır (başlık, anahtar veya IP loglanmaz) ve 403 döner.
  if(!result.ok){console.warn(JSON.stringify({level:'warn',code:'PROXY_SIGNATURE_REJECTED',reason:result.reason,requestId:req.requestId}));return next(new HttpError(403,'PROXY_SIGNATURE_REQUIRED'));}
  // İmzalı istekte istemci IP'si Netlify'ın bağlantı başlığından; geçersizse Express'in hesapladığı IP.
  const forwarded=netlify?req.get('x-nf-client-connection-ip'):result.ip; req.clientIp=isIP(forwarded||'')?forwarded:req.ip;
  // Devam.
  next();
 // Ara katman sonu.
 };
// proxySignatureGuard sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / HTTP giriş güvenliği — Netlify imzalı proxy doğrulaması ve istemci IP'si.
 * Canlıda tarayıcı yalnız Netlify'a (admasol-erp.netlify.app/api/*) istek atar; Netlify isteği Render'a iletirken
 * PROXY_SIGNING_SECRET ile HS256 imzalı x-nf-sign başlığı ekler (netlify.toml: signed = "API_PROXY_SIGNING_SECRET").
 * Backend imzasız/yanlış imzalı /api isteğini 403 ile reddeder: Render adresine doğrudan erişim ve sahte X-Forwarded-For
 * ile giriş sınırını atlatma kapanır. Sağlık uçları bu katmandan önce tanımlıdır, Render kontrolleri etkilenmez.
 * Denetimler: yalnız HS256 ('none' yok), sabit süreli imza karşılaştırması, iss=netlify, süre (30 sn tolerans),
 * site_url izinli frontend adresi, deploy_context varsa 'production' (deploy preview / branch deploy kopyası canlıya erişemez).
 * İmzalı istekte IP, proxy sayısından bağımsız olarak x-nf-client-connection-ip'den okunur.
 * Cloudflare Pages (K-089): Pages Function /api/* isteğini Render'a iletirken aynı anahtarla iss=cloudflare, site_url ve istemci IP'si
 * (CF-Connecting-IP) içeren HS256 imzayı x-proxy-sign başlığında gönderir. site_url isteğin geldiği adrestir; preview adresi
 * (xxx.proje.pages.dev) CLIENT_URL'de olmadığından canlı backend'e erişemez.
 * ipBucket: giriş sınırında IPv6 adresleri /64 ağına göre gruplanır (bir kullanıcı aynı blokta adres değiştirerek
 * sınırı aşamasın); IPv4 aynen kalır. Anahtar yoksa (yerel/test) imza istenmez; production'da anahtar zorunludur.
 */
