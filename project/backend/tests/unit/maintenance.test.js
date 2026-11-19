// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Teknik kayıt temizliği.
import { cleanupOnce,createCleanupRunner } from '../../src/core/maintenance/cleanup.js';
// Outbox abone kaydı.
import { createSubscriberRegistry } from '../../src/core/outbox/registry.js';
// Sağlık kontrolü önbelleği ve güvenli hata teşhisi.
import { cachedCheck,errorDiagnostics } from '../../src/app.js';
// Eşzamanlılık sınırlı scrypt.
import { hashSecret,verifySecret,MAX_CONCURRENT_DERIVATIONS } from '../../src/core/security/kdf.js';

// Test: temizlik yalnız süresi dolmuş tekrar-istek kayıtlarını ve 30 günden eski deneme kayıtlarını, sınırlı parçalar hâlinde siler.
test('Cleanup deletes only expired idempotency records and old attempts, in bounded batches',async()=>{
 const calls=[];
 const db={query:async(sql,options)=>{calls.push({sql,replacements:options.replacements});return sql.includes('idempotency')?[{id:'1'},{id:'2'}]:[{id:'3'}];}};
 assert.deepEqual(await cleanupOnce(db),{idempotency:2,attempts:1});
 assert.match(calls[0].sql,/DELETE FROM core\.idempotency_records[\s\S]*expires_at<=now\(\)[\s\S]*LIMIT :batchSize/);
 assert.match(calls[1].sql,/DELETE FROM system\.login_attempts[\s\S]*make_interval\(days=>:days\)[\s\S]*LIMIT :batchSize/);
 assert.deepEqual(calls.map(call=>call.replacements),[{batchSize:1000},{batchSize:1000,days:30}]);
 // Audit, erişim ve outbox tablolarına dokunulmaz.
 assert.ok(!calls.some(call=>/audit_logs|access_logs|outbox_events|processed_events/.test(call.sql)));
 await assert.rejects(cleanupOnce(db,{batchSize:0}),TypeError);
 assert.throws(()=>createCleanupRunner({}),TypeError);
});
// Test: abone yokken outbox çalıştırıcısı başlatılmaz (server.js bu bilgiye bakar).
test('Subscriber registry reports whether any subscriber exists',()=>{
 const registry=createSubscriberRegistry();
 assert.equal(registry.hasSubscribers(),false);
 registry.register({name:'notifications.mail',events:['sales.order.confirmed'],handle:async()=>{}});
 assert.equal(registry.hasSubscribers(),true);
});
// Test: sağlık kontrolü sonucu kısa süre saklanır; eşzamanlı çağrılar tek kontrolü bekler; hata saklanmaz.
test('Health check cache: one database check per window, shared by concurrent calls, errors not cached',async()=>{
 let runs=0;
 const check=cachedCheck(async()=>{runs++;return {connected:true};},1000);
 const results=await Promise.all([check(),check(),check()]);
 assert.equal(runs,1);assert.ok(results.every(result=>result.connected));
 await check();assert.equal(runs,1);
 let failures=0;
 const failing=cachedCheck(async()=>{failures++;throw new Error('postgresql://user:secret@host/db');},1000);
 await assert.rejects(failing());await assert.rejects(failing());
 assert.equal(failures,2);
});
// Test: 500 logu için yalnız güvenli teşhis alanları (sınıf, SQLSTATE, kısıt); hata mesajı ve beklenmeyen biçimler yazılmaz.
test('Error diagnostics expose class, SQLSTATE and constraint only',()=>{
 const sequelizeError={name:'SequelizeUniqueConstraintError',message:'duplicate key value (email)=(a@b.test)',original:{code:'23505',constraint:'users_email_key',detail:'secret'}};
 assert.deepEqual(errorDiagnostics(sequelizeError),{error:'SequelizeUniqueConstraintError',sql_state:'23505',constraint:'users_email_key'});
 assert.deepEqual(errorDiagnostics(new RangeError('x')),{error:'RangeError'});
 assert.deepEqual(errorDiagnostics({name:'Bad name; DROP',original:{code:'not-a-state',constraint:'Bad Constraint!'}}),{error:'Error'});
 assert.ok(!JSON.stringify(errorDiagnostics(sequelizeError)).includes('a@b.test'));
});
// Test: scrypt aynı anda en çok MAX_CONCURRENT_DERIVATIONS hesap yapar; fazlası sırada bekler ve hepsi doğru sonuç verir.
test('Key derivation runs with bounded concurrency and still verifies correctly',async()=>{
 assert.equal(MAX_CONCURRENT_DERIVATIONS,2);
 const hashes=await Promise.all(['birinci-deger','ikinci-deger','ucuncu-deger','dorduncu-deger'].map(hashSecret));
 const checks=await Promise.all(hashes.map((hash,index)=>verifySecret(['birinci-deger','ikinci-deger','ucuncu-deger','dorduncu-deger'][index],hash,512)));
 assert.deepEqual(checks,[true,true,true,true]);
 assert.equal(await verifySecret('yanlis',hashes[0],512),false);
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri (npm test; DB gerektirmez).
 * Bakım ve dayanıklılık: teknik kayıt temizliğinin yalnız süresi dolmuş/eski satırları sınırlı parçalarla silmesi, abone yokken outbox
 * çalıştırıcısının başlatılmaması için abone denetimi, sağlık kontrolü önbelleği, 500 logunun gizli bilgi taşımaması ve scrypt
 * eşzamanlılık sınırı.
 */
