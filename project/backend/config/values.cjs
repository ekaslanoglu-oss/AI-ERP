// Ortak doğrulama: hem ESM uygulaması hem CommonJS migration CLI kullanır.
// Ortam değişkenlerini okuyup doğrular; hatalı yapılandırmada uygulama hiç başlamaz.
function readEnvironment(source = process.env) {
  // Çalışma ortamı; boşsa geliştirme.
  const nodeEnv = source.NODE_ENV || 'development';
  // Bilinmeyen ortam adı reddedilir.
  if (!['development', 'test', 'production'].includes(nodeEnv)) throw new Error('NODE_ENV geçersiz.');
  // HTTP portu; varsayılan 3000.
  const port = Number(source.PORT || 3000);
  // Port tam sayı ve 1–65535 aralığında olmalı.
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT geçersiz.');
  // DB_SSL verilmişse yalnız 'true' veya 'false' kabul edilir.
  if (source.DB_SSL && !['true', 'false'].includes(source.DB_SSL)) throw new Error('DB_SSL true veya false olmalı.');
  // Uygulamanın kullanacağı DB adresi; boşluklar temizlenir, yoksa boş string.
  const databaseUrl = source.DATABASE_URL?.trim() || '';
  // Adres verilmişse biçimi denetlenir (boşsa geçer; DB'siz geliştirme mümkün).
  validateDatabaseUrl(databaseUrl);
  // Üretimde DB adresi zorunludur.
  if (nodeEnv === 'production' && !databaseUrl) throw new Error('Production için DATABASE_URL gerekli.');
  // İzin verilen frontend adres(ler)i; geliştirmede Vite'ın varsayılan adresi.
  const clientUrl = source.CLIENT_URL || (nodeEnv === 'production' ? '' : 'http://localhost:5173');
  // Virgülle ayrılmış adresler listeye çevrilir, boş girdiler atılır.
  const clientOrigins = clientUrl.split(',').map(value => value.trim()).filter(Boolean);
  // En az bir frontend adresi gerekir (CORS ve CSRF Origin kontrolü buna dayanır).
  if (!clientOrigins.length) throw new Error('CLIENT_URL gerekli.');
  // Her adres tek tek doğrulanır.
  for (const origin of clientOrigins) {
    // Ayrıştırılmış URL nesnesi.
    let url;
    // Geçersiz URL anlamlı bir hata mesajına çevrilir.
    try { url = new URL(origin); } catch { throw new Error('CLIENT_URL geçerli origin içermeli.'); }
    // Yalnız http/https; kullanıcı adı/parola, path veya son '/' olamaz (tam origin eşleşmesi).
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.origin !== origin) {
      // Origin dışı bir değer CORS'u ve Origin kontrolünü bozacağı için reddedilir.
      throw new Error('CLIENT_URL yalnız origin içermeli; path veya son / kullanmayın.');
    // Koşul sonu.
    }
  // Döngü sonu.
  }
  // Uygulamanın gizli anahtarı (güvenlik amaçlı imza/türetme için).
  const authSecret=source.AUTH_SECRET || '';
  // Anahtar verilmişse en az 32 karakter olmalı (tahmin edilemezlik).
  if(authSecret && authSecret.length<32) throw new Error('AUTH_SECRET en az 32 karakter olmalı.');
  // Üretimde anahtar zorunlu.
  if(nodeEnv==='production' && authSecret.length<32) throw new Error('Production için AUTH_SECRET gerekli.');
  // Oturum çerezinin SameSite ayarı; varsayılan 'lax' (aynı site).
  const sessionSameSite=source.SESSION_SAME_SITE||'lax';
  // Yalnız 'lax' veya 'none' desteklenir.
  if(!['lax','none'].includes(sessionSameSite)) throw new Error('SESSION_SAME_SITE lax veya none olmalı.');
  // 'none' Secure çerez gerektirir; bu yüzden yalnız HTTPS üretimde izinli.
  if(sessionSameSite==='none' && nodeEnv!=='production') throw new Error('SameSite none yalnız HTTPS production ortamında kullanılabilir.');
  // Üretimde frontend adreslerinin hepsi HTTPS olmalı.
  if(nodeEnv==='production' && clientOrigins.some(x=>!x.startsWith('https://'))) throw new Error('Production CLIENT_URL HTTPS olmalı.');
  // Netlify imzalı proxy anahtarı (x-nf-sign doğrulaması); verilmişse en az 32 karakter.
  const proxySigningSecret=source.PROXY_SIGNING_SECRET || '';
  // Kısa anahtar tahmin edilebilir; reddedilir.
  if(proxySigningSecret && proxySigningSecret.length<32) throw new Error('PROXY_SIGNING_SECRET en az 32 karakter olmalı.');
  // Üretimde zorunlu: API yalnız imzalı Netlify proxy'si üzerinden çağrılabilir (doğrudan erişim ve sahte IP kapalı).
  if(nodeEnv==='production' && !proxySigningSecret) throw new Error('Production için PROXY_SIGNING_SECRET gerekli.');
  // Önde kaç ters vekil (proxy) olduğu; istemci IP'sinin doğru okunması için.
  const trustProxy=source.TRUST_PROXY_HOPS?Number(source.TRUST_PROXY_HOPS):0;
  // 0–5 arası tam sayı olmalı; fazlası IP sahteciliğine açık kapı bırakır.
  if(!Number.isInteger(trustProxy)||trustProxy<0||trustProxy>5) throw new Error('TRUST_PROXY_HOPS geçersiz.');
  // Outbox çalıştırıcısı API sürecinde çalışsın mı? Varsayılan 'on'; yalnız 'on' / 'off'.
  const outboxRunnerValue=source.OUTBOX_RUNNER || 'on';
  // Bilinmeyen değer reddedilir (yanlış yazım sessizce kapatmasın/açmasın).
  if(!['on','off'].includes(outboxRunnerValue)) throw new Error('OUTBOX_RUNNER on veya off olmalı.');
  // E-posta isteğe bağlıdır; etkin değilken eski kurulumlar aynı şekilde çalışır.
  const mailEnabled=source.MAIL_ENABLED||'false';
  if(!['true','false'].includes(mailEnabled)) throw new Error('MAIL_ENABLED true veya false olmalı.');
  const cleanMail=(key,max)=>{const value=(source[key]||'').trim();if(value.length>max||/[\x00-\x1f\x7f]/.test(value)) throw new Error(key+' geçersiz.');return value;};
  const mailAddress=key=>{const value=cleanMail(key,254);if(value&&!/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(value)) throw new Error(key+' geçerli e-posta olmalı.');return value;};
  const logoUrl=cleanMail('MAIL_LOGO_URL',2048);
  if(logoUrl){let url;try{url=new URL(logoUrl);}catch{throw new Error('MAIL_LOGO_URL geçersiz.');}if(url.protocol!=='https:'||url.username||url.password)throw new Error('MAIL_LOGO_URL HTTPS olmalı.');}
  const mail=Object.freeze({logoUrl,enabled:mailEnabled==='true',apiKey:cleanMail('BREVO_API_KEY',1024),from:mailAddress('MAIL_FROM'),
    fromName:cleanMail('MAIL_FROM_NAME',150),replyTo:mailAddress('MAIL_REPLY_TO')});
  if(mail.enabled&&(!mail.apiKey||!mail.from)) throw new Error('MAIL_ENABLED için BREVO_API_KEY ve MAIL_FROM gerekli.');
  // Yüklenen dosyaların klasörü (K-130); boşsa dosya yükleme kapalıdır. Göreli yol çalışma dizinine göre değişeceği için reddedilir.
  const fileStorageDir=(source.FILE_STORAGE_DIR||'').trim();
  if(fileStorageDir&&!require('node:path').isAbsolute(fileStorageDir)) throw new Error('FILE_STORAGE_DIR tam yol olmalı.');
  // Doğrulanmış ayarlar değiştirilemez (frozen) nesne olarak döner.
  return Object.freeze({ mail, fileStorageDir, outboxRunner:outboxRunnerValue==='on',authSecret,sessionSameSite,trustProxy,proxySigningSecret,port, nodeEnv, clientUrl, clientOrigins: Object.freeze(clientOrigins), databaseUrl,
    // DB bağlantısında SSL kullanılıp kullanılmayacağı.
    ssl: source.DB_SSL === 'true' });
// readEnvironment sonu.
}
// PostgreSQL bağlantı adresini doğrular; geçersizse hata fırlatır.
function validateDatabaseUrl(value) {
  // Boş adres burada hata değildir; zorunluluk çağıran tarafta denetlenir.
  if (!value) return;
  // Ayrıştırılmış URL nesnesi.
  let url;
  // Ayrıştırılamazsa hata verilir; adres parola içerebileceği için mesaja yazılmaz.
  try { url = new URL(value); } catch { throw new Error('Veritabanı bağlantı adresi geçersiz.'); }
  // Protokol postgres(ql) olmalı, sunucu adı ve '/dbadı' bulunmalı.
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
    // Eksik veya yanlış adres reddedilir.
    throw new Error('Geçerli PostgreSQL bağlantı adresi ve veritabanı adı gerekli.');
  // Koşul sonu.
  }
// validateDatabaseUrl sonu.
}
// Uygulama ve migration CLI'nin ortak Sequelize bağlantı ayarları.
function connectionOptions(ssl) {
  // PostgreSQL sürücüsü; SQL sorguları loglanmaz (parametre/kişisel veri sızmasın).
  return { dialect: 'postgres', logging: false,
    // Bağlantı havuzu: en çok 5 bağlantı, 15 sn bağlantı bekleme, 10 sn boşta kalınca kapat.
    pool: { max: 5, min: 0, acquire: 15000, idle: 10000 },
    // Bağlanma 5 sn, tek sorgu 10 sn içinde bitmezse iptal edilir.
    dialectOptions: { connectionTimeoutMillis: 5000, statement_timeout: 10000,
      // SSL açıksa sunucu sertifikası zorunlu olarak doğrulanır.
      ...(ssl ? { ssl: { require: true, rejectUnauthorized: true } } : {}) },
  // Ayar nesnesi sonu.
  };
// connectionOptions sonu.
}
// Fonksiyonlar hem require hem import ile kullanılabilsin diye dışa açılır.
module.exports = { readEnvironment, validateDatabaseUrl, connectionOptions };

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Altyapı / yapılandırma doğrulama (uygulamanın tek doğruluk kaynağı).
 * Ortam değişkenlerinin (.env) okunduğu ve doğrulandığı tek yerdir. Hem ESM uygulaması (environment.js) hem CommonJS
 * migration CLI'si (sequelize.cjs) bu dosyayı kullanır; böylece iki taraf farklı kurallarla çalışamaz.
 * "Hızlı başarısız ol" ilkesi: hatalı/eksik ayarda uygulama hiç ayağa kalkmaz; yanlış yapılandırmayla sessizce çalışmaz.
 * Güvenlik rolü: üretimde HTTPS frontend, en az 32 karakterlik AUTH_SECRET ve PROXY_SIGNING_SECRET, geçerli SameSite ve
 * sınırlı proxy güveni zorunludur. OUTBOX_RUNNER=off, API sürecindeki outbox çalıştırıcısını kapatır (varsayılan açık).
 * Hata mesajları bağlantı adresini (parola içerebilir) asla tekrar etmez.
 * connectionOptions tüm DB bağlantılarının ortak havuz, zaman aşımı ve SSL politikasıdır (tek havuz kuralı: ikinci pg pool yok).
 */
