import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Sequelize } from 'sequelize';
import settings from '../../config/values.cjs';
import { initModels } from '../../src/models/index.js';
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
import { buildAuditRouter } from '../../src/modules/audit/index.js';
import { buildUsersRouter } from '../../src/modules/users/index.js';
import { buildSettingsRouter } from '../../src/modules/settings/index.js';
import { buildAccountingRouter } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
import { buildProductionRouter } from '../../src/modules/production/index.js';
import { url,resetTestDatabase } from '../integration/test-db.js';
import { openBrowser,until } from './browser.js';

const frontend=fileURLToPath(new URL('../../../frontend/',import.meta.url));
const freePort=()=>new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port));});});
// Uygulama izin verilen ekran adresini açılışta okur; bu yüzden boş port seçildikten sonra yüklenir.
const webPort=await freePort(),origin='http://localhost:'+webPort;process.env.CLIENT_URL=origin;
const { createApp }=await import('../../src/app.js');

test('Tarayıcı: giriş → müşteri → teklif → sipariş → iş emri',{timeout:120000},async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:8,min:0}}),models=initModels(db);
 let server,vite,browser;
 t.after(async()=>{await browser?.close();if(vite){const gone=new Promise(resolve=>vite.once('exit',resolve));if(vite.exitCode===null){vite.kill();await gone;}}
  if(server)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});await db.close();});
 const email='e2e-admin@example.test',password='Tarayici-testi-2026!';
 await bootstrapAdmin(db,models,{email,fullName:'Deneme Yöneticisi',password});
 const secret='browser-flow-secret-'.repeat(4),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),usersRouter:buildUsersRouter({...deps,secret}),
  settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),productionRouter:buildProductionRouter({...deps,secret})}).listen(0,'localhost');
 await new Promise(resolve=>server.once('listening',resolve));
 const api=`http://localhost:${server.address().port}/api/v1`;
 vite=spawn(process.execPath,['node_modules/vite/bin/vite.js','--port',String(webPort),'--strictPort'],{cwd:frontend,stdio:'ignore',env:{...process.env,VITE_API_BASE_URL:api}});
 await until(async()=>(await fetch(origin)).ok,'ekran sunucusu',30000);
 // Gönderim için gereken firma bilgisi (bu testin konusu değil; doğrudan eklenir).
 await db.query(`INSERT INTO core.company_profile(id,legal_name,short_name,address) VALUES(1,'Örnek Havacılık Ltd. Şti.','ÖRNEK','Ankara')`);
 await db.query(`INSERT INTO core.company_bank_accounts(currency,bank_name,iban) VALUES('TRY','Test Bank','TR330006100519786457841326')`);
 browser=await openBrowser();const {has,click,fill,js}=browser;

 await t.test('Yanlış parola içeri almaz, doğru parola alır',async()=>{
  await browser.open(origin);
  await until(()=>js(`!!document.getElementById('email')`),'giriş ekranı',30000);
  const submit=()=>js(`document.getElementById('email').form.requestSubmit()`);
  await fill('E-posta',email);await fill('Parola','Yanlis-parola-2026!');await submit();
  await until(()=>js(`!!document.querySelector('[role=alert]')?.innerText.trim()`),'yanlış parola uyarısı');
  assert.ok(await js(`!!document.getElementById('email')`));
  await fill('Parola',password);await submit();await has('Hesabım');
 });
 await t.test('Müşteri eklenir, teklif hazırlanıp gönderilir ve kabul edilir',async()=>{
  await menu('Tanımlar','Müşteriler');await click('+ Yeni müşteri');
  await fill('Unvan / ad soyad','Deneme Makina A.Ş.');await fill('Müşteri kodu ön eki','DNM');await click('Müşteriyi kaydet');await has('Kalite ve belge şartları');
  await menu('Satış','Teklifler');await click('+ Yeni teklif');
  const id=await until(()=>js(`[...document.querySelectorAll('select option')].find(o=>o.innerText.includes('Deneme Makina'))?.value`),'müşteri seçeneği');
  await fill('Müşteri',id);await click('Taslak oluştur');
  await click("Excel'den yapıştır");
  await js(`(()=>{const e=[...document.querySelectorAll('textarea')].find(x=>x.placeholder.includes('Gövde'));Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'PRC-900\\tGövde\\tA\\t20\\t150,50');e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await click('Kalemleri ekle');await click('Kaydet');
  await click('Sürümü dondur / gönderildi işaretle');await click('Kabul edildi');
  await has('Müşteri kabulünü kaydet');await click('Kaydet');await has('Müşteri kabulü kaydedildi.');await has('₺3.612,00');
  assert.deepEqual(await db.query(`SELECT status FROM sales.quotes`,{type:Sequelize.QueryTypes.SELECT}),[{status:'accepted'}]);
 });
 await t.test('Teklif siparişe dönüşür, onayla iş emri açılır ve üretimde görünür',async()=>{
  await click('Siparişe dönüştür');await fill('Müşteri sipariş no (PO)','PO-E2E-1');await click('Taslak sipariş aç');
  await until(async()=>(await db.query(`SELECT 1 FROM sales.orders`,{type:Sequelize.QueryTypes.SELECT})).length===1,'sipariş kaydı');
  await menu('Satış','Siparişler');await has('PO-E2E-1');
  await click('Aç');
  await click('Siparişi onayla');await has('Onaydan önce sipariş termini girilmeli.');// terminsiz onay olmaz
  await fill('Sipariş termini','2099-12-15');await click('Kaydet');await click('Siparişi onayla');await has('iş emirleri açıldı');
  const [work]=await db.query(`SELECT number,quantity::text AS quantity FROM production.work_orders`,{type:Sequelize.QueryTypes.SELECT});
  assert.match(work.number,/^IE-\d{4}-0001-001$/);assert.equal(Number(work.quantity),20);
  await menu('Üretim','İş emirleri');await has(work.number);await has('PRC-900');
 });
 assert.deepEqual(browser.errors,[],'tarayıcıda hata olmamalı');

 async function menu(group,item) {
  const find=`[...document.querySelectorAll('nav button,nav a,aside button,aside a')].find(b=>b.innerText.trim().split('\\n')[0].toLocaleLowerCase('tr')===${JSON.stringify(item.toLocaleLowerCase('tr'))}&&b.offsetParent)`;
  if(!await js('!!'+find))await click(group);
  await until(()=>js(`(()=>{const e=${find};if(!e)return false;e.click();return true;})()`),'menü '+item);
 }
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / uçtan uca iş akışı. Ayrı *_test veritabanı, gerçek API, gerçek ekran ve ekransız Chrome ile çalışır.
 */
