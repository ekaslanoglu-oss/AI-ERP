// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Parola özetleme ve doğrulama.
import { hashPassword,verifyPassword } from '../../src/modules/auth/password.js';
// Çerez ayarları, çerezden belirteç okuma ve geçici proxy ölçümü.
import { cookieOptions,readToken,proxyHopReport } from '../../src/modules/auth/controller.js';
// İzin denetimi ara katmanı.
import { requirePermission } from '../../src/modules/auth/policies.js';
// Giriş gövdesi doğrulama.
import { loginInput } from '../../src/modules/auth/schemas.js';
// Ortam değişkeni doğrulayıcısı.
import settings from '../../config/values.cjs';

// Test: özetler rastgele tuz kullanır ve yalnız birebir aynı parolayı kabul eder.
test('Password hashes use random salt and verify exact input',async()=>{
 // Türkçe karakterli örnek parola.
 const password='Örnek uzun parola 2026!';
 // Parola özetlenir.
 const hash=await hashPassword(password);
 // Aynı parolanın ikinci özeti farklı olmalı (rastgele tuz).
 assert.notEqual(hash,await hashPassword(password));
 // Özet düz parolayı içermemeli.
 assert.ok(!hash.includes(password));
 // Doğru parola kabul edilmeli.
 assert.equal(await verifyPassword(password,hash),true);
 // Bir karakter fazlası reddedilmeli.
 assert.equal(await verifyPassword(password+'x',hash),false);
 // Bozuk özet reddedilmeli (hata fırlatmadan).
 assert.equal(await verifyPassword(password,'broken'),false);
 // 12 karakterden kısa parola özetlenmemeli.
 await assert.rejects(hashPassword('short'));
// Test sonu.
});
// Test: güvenli çerez ayarları ve çift çerezin reddi.
test('Secure host cookies and duplicate cookie rejection',()=>{
 // Üretimde: HttpOnly, Secure, SameSite=Lax, path=/.
 assert.deepEqual(cookieOptions(true),{httpOnly:true,secure:true,sameSite:'lax',path:'/'});
 // Farklı site modunda SameSite=None.
 assert.equal(cookieOptions(true,true).sameSite,'none');
 // Geçerli biçimde örnek belirteç (64 onaltılık karakter).
 const token='a'.repeat(64);
 // Tek çerez doğru okunmalı.
 assert.equal(readToken({headers:{cookie:'erp_session='+token}},'erp_session'),token);
 // Aynı adda iki çerez varsa belirteç yok sayılmalı.
 assert.equal(readToken({headers:{cookie:'erp_session='+token+'; erp_session='+token}},'erp_session'),null);
 // Biçimi bozuk belirteç yok sayılmalı.
 assert.equal(readToken({headers:{cookie:'erp_session=bad'}},'erp_session'),null);
// Test sonu.
});
// Test: oturumsuz veya izinsiz istek reddedilir; yönetici rol adı tek başına izin vermez.
test('Policy denies anonymous/missing permission and does not bypass administrator role',()=>{
 // Oturumsuz istek ve izni olmayan yönetici rolü denenir.
 for(const req of [{},{auth:{roles:['system_admin'],permissions:[]}}]){
  // Ara katman çalıştırılır; next'e verilen hata 401 veya 403 olmalı.
  let error;requirePermission('system.permissions.read')(req,{},e=>{error=e;});assert.ok([401,403].includes(error.status));
 // Döngü sonu.
 }
 // next'in çağrılıp çağrılmadığını anlamak için başlangıç değeri.
 let error='not-called';
 // İzni olan kullanıcıda next hatasız (undefined ile) çağrılmalı.
 requirePermission('system.permissions.read')({auth:{permissions:['system.permissions.read']}},{},e=>{error=e;});assert.equal(error,undefined);
// Test sonu.
});
// Test: geçici proxy ölçümü Express'in güven sayısı kuralını izler.
test('Proxy hop report follows Express trust-count selection',()=>{
 // İstemci → Netlify → Render zinciri: XFF 'istemci, netlify', soket Render proxy'si.
 const headers={'x-forwarded-for':'203.0.113.7, 198.51.100.2','x-nf-client-connection-ip':'203.0.113.7'};
 // Sahte istek.
 const report=proxyHopReport({ip:'10.0.0.1',socket:{remoteAddress:'10.0.0.1'},get:name=>headers[name.toLowerCase()]});
 // 0 → soket, 1 → son proxy, 2 → istemci, fazlası en soldaki adreste kalır.
 assert.deepEqual(report.by_hops,{0:'10.0.0.1',1:'198.51.100.2',2:'203.0.113.7',3:'203.0.113.7',4:'203.0.113.7',5:'203.0.113.7'});
 // Zincir uzunluğu ve Netlify başlığı.
 assert.equal(report.forwarded_count,2);assert.equal(report.nf_client_connection_ip,'203.0.113.7');
// Test sonu.
});
// Test: giriş gövdesi fazla alanları (ör. role) reddeder ve e-postayı normalleştirir.
test('Login payload rejects extra privilege fields and normalizes email',()=>{
 // Boşluklu büyük harf e-posta kırpılıp küçültülmeli.
 assert.deepEqual(loginInput({email:' ADMIN@EXAMPLE.TEST ',password:'p'}),{email:'admin@example.test',password:'p'});
 // null, dizi, fazla alanlı nesne ve metin olmayan parola reddedilmeli.
 for(const value of [null,[],{email:'a@b.test',password:'p',role:'admin'},{email:'a@b.test',password:{}}])
  // Her biri hata fırlatmalı.
  assert.throws(()=>loginInput(value));
// Test sonu.
});
// Test: üretim ayarları güçlü anahtar, HTTPS ve geçerli SameSite ister.
test('Production config requires strong secret, HTTPS and explicit same-site setting',()=>{
 // Anahtarı olmayan temel üretim ayarı.
 const base={NODE_ENV:'production',DATABASE_URL:'postgres://example@localhost/demo',CLIENT_URL:'https://app.example.test'};
 // Anahtarsız üretim reddedilmeli.
 assert.throws(()=>settings.readEnvironment(base));
 // Kısa anahtar reddedilmeli.
 assert.throws(()=>settings.readEnvironment({...base,AUTH_SECRET:'short'}));
 // Üretimde HTTP frontend adresi reddedilmeli.
 assert.throws(()=>settings.readEnvironment({...base,AUTH_SECRET:'s'.repeat(64),CLIENT_URL:'http://example.test'}));
 // Geliştirmede SameSite=None reddedilmeli.
 assert.throws(()=>settings.readEnvironment({SESSION_SAME_SITE:'none'}));
 // Geçerli üretim ayarında varsayılan SameSite 'lax' olmalı.
 assert.equal(settings.readEnvironment({...base,AUTH_SECRET:'s'.repeat(64)}).sessionSameSite,'lax');
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri (npm test; DB gerektirmez).
 * Auth modülünün DB'siz test edilebilen güvenlik kurallarını doğrular: parola özetinde rastgele tuz ve birebir eşleşme,
 * güvenli çerez ayarları ve çift çerez reddi, izin politikasının rol adıyla atlatılamaması, giriş gövdesinde fazla alan reddi,
 * üretim yapılandırmasının güçlü anahtar/HTTPS/SameSite zorunluluğu.
 * Proje kuralı: her yeni özellik için findings.md'deki "Kabul" maddeleri bu tür testlerle yazılır.
 */
