// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Test imzası üretmek için HMAC.
import { createHmac } from 'node:crypto';
// Bir olayın gerçekleşmesini Promise ile beklemek için.
import { once } from 'node:events';
// Test edilecek doğrulayıcı, IP grubu ve ara katman.
import { verifyNetlifySignature,ipBucket,proxySignatureGuard } from '../../src/core/proxy-signature.js';
// Test edilecek uygulama fabrikası.
import { createApp } from '../../src/app.js';
// Test anahtarı ve izinli site.
const secret='s'.repeat(64),site='https://admasol-erp.netlify.app';
// Nesneyi base64url JSON parçasına çevirir.
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
// Netlify biçiminde HS256 JWS üretir; alanlar ve anahtar testte değiştirilebilir.
function sign({header={alg:'HS256',typ:'JWT'},payload={},key=secret}={}) {
 // Varsayılan yük: Netlify, izinli site, 60 sn geçerli.
 const body=part(header)+'.'+part({iss:'netlify',site_url:site,deploy_context:'production',exp:Math.floor(Date.now()/1000)+60,...payload});
 // İmza eklenir.
 return body+'.'+createHmac('sha256',key).update(body).digest('base64url');
// sign sonu.
}
// Doğrulama ayarı.
const options={secret,siteOrigins:[site]};
// Test: geçerli imza kabul edilir; her bozulma kendi nedeniyle reddedilir.
test('Netlify signature accepts valid token and rejects each tampering',()=>{
 // Geçerli imza.
 assert.deepEqual(verifyNetlifySignature(sign(),options),{ok:true});
 // [token, beklenen neden] çiftleri.
 const cases=[[undefined,'missing'],['a.b','format'],[sign({header:{alg:'none'}}),'algorithm'],[sign({header:{alg:'HS512'}}),'algorithm'],
  // Yanlış anahtar, yanlış yayıncı, süresi dolmuş, başka site, bozuk site adresi.
  [sign({key:'x'.repeat(64)}),'signature'],[sign({payload:{iss:'evil'}}),'issuer'],[sign({payload:{exp:Math.floor(Date.now()/1000)-120}}),'expired'],
  // Başka Netlify sitesi ve bozuk adres.
  [sign({payload:{site_url:'https://evil.netlify.app'}}),'site'],[sign({payload:{site_url:'not a url'}}),'site'],
  // Aynı sitenin deploy preview / branch deploy kopyası canlı backend'e erişemez.
  [sign({payload:{deploy_context:'deploy-preview'}}),'context'],[sign({payload:{deploy_context:'branch-deploy'}}),'context']];
 // Her biri beklenen nedenle reddedilmeli.
 for(const [token,reason] of cases) assert.deepEqual(verifyNetlifySignature(token,options),{ok:false,reason});
 // Dağıtım bağlamı alanı olmayan (eski biçim) imza kabul edilir.
 assert.deepEqual(verifyNetlifySignature(sign({payload:{deploy_context:undefined}}),options),{ok:true});
 // Yük değiştirilip imza korunursa reddedilmeli.
 const [h,,s]=sign().split('.');assert.equal(verifyNetlifySignature(h+'.'+part({iss:'netlify',site_url:site,exp:9999999999,admin:true})+'.'+s,options).reason,'signature');
// Test sonu.
});
// Test: IPv6 /64'e indirgenir; IPv4 ve eşlemeli IPv4 aynen kalır.
test('IP bucket groups IPv6 by /64 and keeps IPv4',()=>{
 // Aynı /64 bloğundaki iki adres aynı grup.
 assert.equal(ipBucket('2a00:1d36:2c3c:6100:59b9:2c56:1187:dd39'),'2a00:1d36:2c3c:6100::/64');assert.equal(ipBucket('2a00:1d36:2c3c:6100::1'),'2a00:1d36:2c3c:6100::/64');
 // Farklı blok farklı grup; kısaltılmış ve bölge kimlikli yazım.
 assert.equal(ipBucket('2a00:1d36:2c3c:6101::1'),'2a00:1d36:2c3c:6101::/64');assert.equal(ipBucket('::1'),'0:0:0:0::/64');assert.equal(ipBucket('fe80::1%eth0'),'fe80:0:0:0::/64');
 // IPv4, eşlemeli IPv4 ve geçersiz değer.
 assert.equal(ipBucket('203.0.113.7'),'203.0.113.7');assert.equal(ipBucket('::ffff:203.0.113.7'),'203.0.113.7');assert.equal(ipBucket(undefined),'unknown');
// Test sonu.
});
// Test: ara katman imzalı istekte IP'yi Netlify başlığından alır; anahtar yoksa imza istemez.
test('Guard takes client IP from Netlify header only when signed',()=>{
 // Sahte istek üreticisi.
 const request=headers=>({ip:'10.0.0.1',requestId:'r',get:name=>headers[name.toLowerCase()]});
 // İmzalı istek: IP başlıktan.
 let req=request({'x-nf-sign':sign(),'x-nf-client-connection-ip':'2a00:1d36::1'}),error='none';proxySignatureGuard(options)(req,{},e=>{error=e;});
 // Hata yok, IP başlıktaki adres.
 assert.equal(error,undefined);assert.equal(req.clientIp,'2a00:1d36::1');
 // Geçersiz IP başlığı Express IP'sine düşer.
 req=request({'x-nf-sign':sign(),'x-nf-client-connection-ip':'not-an-ip'});proxySignatureGuard(options)(req,{},()=>{});assert.equal(req.clientIp,'10.0.0.1');
 // Anahtar yoksa imzasız istek geçer, IP Express'ten.
 req=request({'x-nf-client-connection-ip':'1.2.3.4'});proxySignatureGuard({secret:'',siteOrigins:[]})(req,{},e=>{error=e;});assert.equal(error,undefined);assert.equal(req.clientIp,'10.0.0.1');
// Test sonu.
});
// Test: HTTP'de sağlık uçları imzasız açık; diğer /api uçları imzasız 403, imzalıysa route'a ulaşır.
test('HTTP: health stays open, other API routes require signature',async t=>{
 // Anahtarlı uygulama; sahte hazırlık kontrolü ve oturum isteyen sahte auth router'ı (test .env'deki DB/gizli anahtara bağlı olmasın).
 const authRouter=(_req,res)=>res.status(401).json({error:'SESSION_REQUIRED'});
 const server=createApp({proxySigning:options,authRouter,readinessCheck:async()=>({configured:true,connected:true,migrationsReady:true})}).listen(0,'127.0.0.1');
 // Dinleme beklenir; test sonunda kapatılır.
 await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 // İstek yardımcısı.
 const call=(path,headers={})=>fetch(`http://127.0.0.1:${server.address().port}${path}`,{headers:{'X-ERP-Request':'1',...headers}});
 // Sağlık uçları imzasız 200.
 assert.equal((await call('/api/v1/health/live')).status,200);assert.equal((await call('/api/v1/health/ready')).status,200);
 // İmzasız /me 403 PROXY_SIGNATURE_REQUIRED; sahte X-Forwarded-For işe yaramaz.
 const unsigned=await call('/api/v1/auth/me',{'X-Forwarded-For':'1.2.3.4'});assert.equal(unsigned.status,403);assert.equal((await unsigned.json()).error,'PROXY_SIGNATURE_REQUIRED');
 // Yanlış anahtarla imzalı istek de 403.
 assert.equal((await call('/api/v1/audit/audit-logs',{'x-nf-sign':sign({key:'k'.repeat(64)})})).status,403);
 // İmzalı istek route'a ulaşır: oturum yok → 401 (403 değil).
 assert.equal((await call('/api/v1/auth/me',{'x-nf-sign':sign()})).status,401);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri — Netlify imzalı proxy doğrulaması (npm test; DB gerektirmez).
 * Doğrulananlar: geçerli HS256 imzanın kabulü; eksik/bozuk biçim, 'none' ve başka algoritma, yanlış anahtar, değiştirilmiş
 * yük, yanlış yayıncı, süresi dolmuş, başka site imzalarının reddi; IPv6 /64 gruplaması; IP'nin yalnız imzalı istekte
 * Netlify başlığından okunması; sağlık uçlarının imzasız açık, diğer /api uçlarının imzasız 403 olması.
 */

// K-089 Cloudflare Pages: imzayı frontend/functions/api/[[path]].js üretir (iss=cloudflare, x-proxy-sign, IP yükte).
test('Cloudflare signature: own header and issuer, IP from signed payload, headers cannot be mixed',()=>{
 const cf=(payload={})=>sign({payload:{iss:'cloudflare',deploy_context:undefined,ip:'203.0.113.9',...payload}});
 assert.deepEqual(verifyNetlifySignature(cf(),{...options,issuer:'cloudflare'}),{ok:true,ip:'203.0.113.9'});
 // Netlify imzası Cloudflare başlığında, Cloudflare imzası Netlify başlığında geçmez.
 assert.equal(verifyNetlifySignature(sign(),{...options,issuer:'cloudflare'}).reason,'issuer');
 assert.equal(verifyNetlifySignature(cf(),options).reason,'issuer');
 const request=headers=>({ip:'10.0.0.1',requestId:'r',get:name=>headers[name.toLowerCase()]});
 let req=request({'x-proxy-sign':cf()}),error='none';proxySignatureGuard(options)(req,{},e=>{error=e;});
 assert.equal(error,undefined);assert.equal(req.clientIp,'203.0.113.9');
 // Başka site (ör. preview adresi) ve imzasız istek reddedilir.
 for(const headers of [{'x-proxy-sign':cf({site_url:'https://abc.erp.pages.dev'})},{'x-proxy-sign':'a.b.c'},{}]) {
  error='none';proxySignatureGuard(options)(request(headers),{},e=>{error=e;});assert.equal(error?.status,403);
 }
});
// K-089: Pages Function gerçek backend'e imzalı iletir; tarayıcının taklit ettiği imza/IP başlıkları atılır.
test('Cloudflare Pages Function proxies to backend with a valid signature',async t=>{
 const { onRequest }=await import('../../../frontend/functions/api/[[path]].js');
 const seen=[];
 const authRouter=(req,res)=>{seen.push({ip:req.clientIp,cookie:req.get('cookie'),key:req.get('idempotency-key'),body:req.body&&Object.keys(req.body).length?JSON.stringify(req.body):undefined});res.status(401).json({error:'SESSION_REQUIRED'});};
 const server=createApp({proxySigning:options,authRouter,readinessCheck:async()=>({configured:true,connected:true,migrationsReady:true})}).listen(0,'127.0.0.1');
 await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 // Test sunucusu http; Function yalnız https hedef kabul eder, bu yüzden fetch hedefi testte yerel adrese çevrilir.
 const realFetch=globalThis.fetch;const backend='http://127.0.0.1:'+server.address().port;
 globalThis.fetch=(url,init)=>realFetch(String(url).replace('https://backend.example',backend),init);t.after(()=>{globalThis.fetch=realFetch;});
 const env={API_PROXY_TARGET:'https://backend.example',API_PROXY_SIGNING_SECRET:secret};
 const browser=(headers={})=>new Request(site+'/api/v1/auth/session',{headers:{'X-ERP-Request':'1','cookie':'erp_session=x','cf-connecting-ip':'198.51.100.4',...headers}});
 const res=await onRequest({request:browser({'x-nf-client-connection-ip':'1.1.1.1'}),env});
 assert.equal(res.status,401);assert.deepEqual(seen.at(-1),{ip:'198.51.100.4',cookie:'erp_session=x',key:undefined,body:undefined});
 // POST gövdesi ve Idempotency-Key aynen iletilir.
 const post=new Request(site+'/api/v1/auth/login',{method:'POST',headers:{'X-ERP-Request':'1','Content-Type':'application/json','Idempotency-Key':'k-1'},body:'{"a":1}'});
 assert.equal((await onRequest({request:post,env})).status,401);assert.deepEqual([seen.at(-1).key,seen.at(-1).body],['k-1','{"a":1}']);
 // Tarayıcının gönderdiği sahte x-nf-sign atılır; istek yine Cloudflare imzasıyla geçer.
 assert.equal((await onRequest({request:browser({'x-nf-sign':'a.b.c'}),env})).status,401);
 // Başka adresten (preview) gelen istek backend'de 403; ayar eksikse Function 503.
 const preview=new Request('https://abc.erp.pages.dev/api/v1/auth/session',{headers:{'X-ERP-Request':'1'}});
 assert.equal((await onRequest({request:preview,env})).status,403);
 assert.equal((await onRequest({request:browser(),env:{API_PROXY_TARGET:'https://backend.example'}})).status,503);
 assert.equal((await onRequest({request:browser(),env:{...env,API_PROXY_TARGET:'http://backend.example'}})).status,503);
});

// K-093: Render önündeki Cloudflare'in JSON olmayan 429'u (istek backend'e ulaşmadı) aynı gövdeyle tekrar gönderilir;
// backend'in kendi JSON 429'u tekrar edilmez; tekrarlar tükenince son yanıt tarayıcıya döner.
test('Proxy retries edge 429 (non-JSON) but not backend 429',async t=>{
 const { onRequest }=await import('../../../frontend/functions/api/[[path]].js');
 const realFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=realFetch;});
 const env={API_PROXY_TARGET:'https://backend.example',API_PROXY_SIGNING_SECRET:secret,API_PROXY_RETRY_DELAY_MS:'1'};
 const post=()=>new Request(site+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'k-9'},body:'{"a":1}'});
 const run=async replies=>{const calls=[];globalThis.fetch=async(_url,init)=>{calls.push({body:new TextDecoder().decode(init.body),sign:init.headers.get('x-proxy-sign')});return replies[Math.min(calls.length-1,replies.length-1)]();};return {res:await onRequest({request:post(),env}),calls};};
 const edge=()=>new Response('<html>Just a moment...</html>',{status:429,headers:{'content-type':'text/html'}});
 const ok=()=>Response.json({ok:true});
 const own=()=>Response.json({error:'TOO_MANY_ATTEMPTS'},{status:429});
 let {res,calls}=await run([edge,edge,ok]);
 assert.equal(res.status,200);assert.equal(calls.length,3);assert.ok(calls.every(c=>c.body==='{"a":1}'&&c.sign));
 ({res,calls}=await run([own]));
 assert.equal(res.status,429);assert.equal(calls.length,1);
 ({res,calls}=await run([edge]));
 assert.equal(res.status,429);assert.equal(calls.length,4);
});
