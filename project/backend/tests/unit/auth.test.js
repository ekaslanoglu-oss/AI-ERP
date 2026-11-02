// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Parola özetleme ve doğrulama.
import { hashPassword,verifyPassword } from '../../src/modules/auth/password.js';
// Çerez ayarları ve çerezden belirteç okuma.
import { cookieOptions,readToken } from '../../src/modules/auth/controller.js';
// İzin denetimi ara katmanı.
import { requirePermission } from '../../src/modules/auth/policies.js';
// Giriş ve parola değiştirme gövdesi doğrulama.
import { loginInput,passwordChangeInput } from '../../src/modules/auth/schemas.js';
// Kullanıcı yanıt alan filtresi.
import { presentUser } from '../../src/modules/auth/presenter.js';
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
 // İzni olan ve parolasını değiştirmiş kullanıcıda next hatasız (undefined ile) çağrılmalı.
 requirePermission('system.permissions.read')({auth:{must_change_password:false,permissions:['system.permissions.read']}},{},e=>{error=e;});assert.equal(error,undefined);
// Test sonu.
});
// Test: geçici parolalı kullanıcı izni olsa da işlem yapamaz; bayrak bilinmiyorsa da kapalı kalır (fail-closed).
test('Pending password change blocks every permissioned endpoint, including unknown flag',()=>{
 // Bayrak true ve bayrak hiç yok.
 for(const flag of [true,undefined]){
  // İzni var ama parola değişikliği bekliyor.
  let error;requirePermission('system.permissions.read')({auth:{must_change_password:flag,permissions:['system.permissions.read']}},{},e=>{error=e;});
  // 403 PASSWORD_CHANGE_REQUIRED.
  assert.equal(error.status,403);assert.equal(error.code,'PASSWORD_CHANGE_REQUIRED');
 // Döngü sonu.
 }
// Test sonu.
});
// Test: parola değiştirme gövdesi; fazla alan, kurala uymayan ve aynı parola reddedilir.
test('Password change payload enforces policy and rejects reuse',()=>{
 // Geçerli gövde.
 assert.deepEqual(passwordChangeInput({current_password:'eski-parola-2026',new_password:'Yeni-parola-2026!'}),{currentPassword:'eski-parola-2026',newPassword:'Yeni-parola-2026!'});
 // Biçim hataları 400.
 for(const value of [null,[],{current_password:'x',new_password:'Yeni-parola-2026!',role:'admin'},{current_password:'',new_password:'Yeni-parola-2026!'},{current_password:'x'}])
  // Her biri INVALID_INPUT.
  assert.throws(()=>passwordChangeInput(value),error=>error.status===400&&error.code==='INVALID_INPUT');
 // Kısa yeni parola 422 PASSWORD_POLICY.
 assert.throws(()=>passwordChangeInput({current_password:'x',new_password:'kisa'}),error=>error.status===422&&error.code==='PASSWORD_POLICY');
 // Aynı parola 422 PASSWORD_REUSED.
 assert.throws(()=>passwordChangeInput({current_password:'Ayni-parola-2026!',new_password:'Ayni-parola-2026!'}),error=>error.status===422&&error.code==='PASSWORD_REUSED');
// Test sonu.
});
// Test: kullanıcı yanıtı must_change_password'ü mantıksal olarak taşır; ek alan sızmaz.
test('Auth presenter exposes password change flag and nothing else',()=>{
 // Fazladan alanlı kullanıcı.
 const user=presentUser({id:7,email:'a@b.test',full_name:'Ad',must_change_password:true,roles:[],permissions:[],password_hash:'x',session_id:'9',permission_version:3});
 // Yalnız izinli alanlar.
 assert.deepEqual(Object.keys(user),['id','email','full_name','must_change_password','roles','permissions']);assert.equal(user.must_change_password,true);
 // Bayrak yoksa false.
 assert.equal(presentUser({id:1,email:'a@b.test',full_name:'Ad',roles:[],permissions:[]}).must_change_password,false);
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
 // Auth anahtarı olmayan temel üretim ayarı (proxy imza anahtarı var).
 const base={NODE_ENV:'production',DATABASE_URL:'postgres://example@localhost/demo',CLIENT_URL:'https://app.example.test',PROXY_SIGNING_SECRET:'p'.repeat(64)};
 // Proxy imza anahtarı olmayan veya kısa olan üretim ayarı reddedilmeli.
 assert.throws(()=>settings.readEnvironment({...base,AUTH_SECRET:'s'.repeat(64),PROXY_SIGNING_SECRET:''}),/PROXY_SIGNING_SECRET/);
 // Kısa anahtar.
 assert.throws(()=>settings.readEnvironment({...base,AUTH_SECRET:'s'.repeat(64),PROXY_SIGNING_SECRET:'short'}),/PROXY_SIGNING_SECRET/);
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
 * güvenli çerez ayarları ve çift çerez reddi, izin politikasının rol adıyla atlatılamaması, zorunlu parola değişikliğinde
 * izinli uçların kapanması (bayrak bilinmiyorsa da), parola değiştirme gövdesi kuralları, presenter alan listesi,
 * giriş gövdesinde fazla alan reddi, üretim yapılandırmasının güçlü anahtar/HTTPS/SameSite zorunluluğu.
 * Proje kuralı: her yeni özellik için findings.md'deki "Kabul" maddeleri bu tür testlerle yazılır.
 */
