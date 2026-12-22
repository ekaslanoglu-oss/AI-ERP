// Migration CLI'yi ayrı süreç olarak çalıştırmak için.
import { spawn } from 'node:child_process';
// file:// URL'sini dosya yoluna çevirmek için.
import { fileURLToPath } from 'node:url';
// Geçici sıfırlama bağlantısı.
import { Sequelize } from 'sequelize';
// .env dosyasını yüklemek için.
import dotenv from 'dotenv';
// Ortak bağlantı ayarları.
import settings from '../../config/values.cjs';
// backend klasörünün yolu bulunur ve oradaki .env yüklenir.
export const backend=fileURLToPath(new URL('../../',import.meta.url));dotenv.config({path:backend+'.env'});
// Not: testler createApp'e proxySigning:{secret:null} verir; yerel .env'deki PROXY_SIGNING_SECRET imzasız test isteklerini 403 ile reddetmesin.
// Test DB adresi.
export const url=process.env.TEST_DATABASE_URL;
// Güvenlik kilidi: DB adı '_test' ile bitmeli, yazma izni açıkça verilmeli, üretim ortamı olmamalı.
if(!url||!decodeURIComponent(new URL(url).pathname).endsWith('_test')||process.env.ALLOW_TEST_DB_WRITES!=='1'||process.env.NODE_ENV==='production')
 // Koşullar sağlanmazsa test hiç başlamaz.
 throw new Error('Ayrı *_test DB ve ALLOW_TEST_DB_WRITES=1 gerekli.');
// Test DB'si uygulama veya migration DB'siyle aynıysa test yasak.
if(url===process.env.DATABASE_URL||url===process.env.MIGRATION_DATABASE_URL)throw new Error('Uygulama DB üzerinde test yasak.');
// Kural: migration yeni izni yalnız system_admin rolü varsa ekler; temiz DB'de izin tablosu boş kalmalı.
// İstisnalar: aşağıdaki migration'lar izinleri rol olmasa da ekler (canlıda çalıştı, geçmiş migration değişmez).
// Her biri izin başına bir 'system.permission.created' denetim kaydı yazar. Yeni migration bu listeye eklenmez, kurala uyar.
export const MIGRATION_SEEDED_PERMISSIONS=Object.freeze({
 'migration:20261209000100-quote-email-deliveries':['sales.quotes.email','sales.quotes.email.resolve'],
 'migration:20261214000100-dispatch-loss':['external.dispatches.close-loss'],
 'migration:20261214000200-stock-documents':['stock.warehouses.read','stock.warehouses.create','stock.warehouses.update',
  'stock.stocktakes.read','stock.stocktakes.create','stock.stocktakes.count','stock.stocktakes.approve',
  'stock.transfers.read','stock.transfers.create','stock.transfers.dispatch','stock.transfers.receive'],
 'migration:20261214000300-stock-tools':['stock.units.read','stock.units.create','stock.units.update','stock.calibrations.read',
  'stock.tool-loans.read','stock.tool-loans.issue','stock.tool-loans.return','stock.tool-life.read','stock.tool-life.record'],
});
// Temiz DB'de beklenen izin kodları (sıralı).
export const seededPermissionCodes=()=>Object.values(MIGRATION_SEEDED_PERMISSIONS).flat().sort();
// Temiz DB'de beklenen migration denetim kayıtlarının request_id listesi (sıralı).
export const seededAuditRequestIds=()=>Object.entries(MIGRATION_SEEDED_PERMISSIONS).flatMap(([id,codes])=>codes.map(()=>id)).sort();
// Test DB'sine migration'ları uygular (gerçek DB adresleri boşaltılarak).
export function migrate(){
 // CLI bitince çözülen Promise.
 return new Promise((resolve,reject)=>{
  // sequelize-cli db:migrate ayrı süreçte, backend klasöründe; test modu; çıktı gizlenir.
  const child=spawn(process.execPath,['node_modules/sequelize-cli/lib/sequelize','--options-path','./sequelize-options.cjs','db:migrate'],{cwd:backend,
   // Uygulama/migration adresleri boşaltılır ki yanlışlıkla gerçek DB'ye gidilmesin.
   env:{...process.env,NODE_ENV:'test',DATABASE_URL:'',MIGRATION_DATABASE_URL:''},stdio:'ignore'});
  // Süreç başlatılamazsa veya hata koduyla biterse test başarısız.
  child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('Test migration başarısız.')));
 // Promise sonu.
 });
// migrate sonu.
}
// Test DB'sindeki bu projeye ait şemaları siler ve migration'ları baştan uygular.
export async function resetTestDatabase(){
 // Tek bağlantılı geçici bağlantı.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:1,min:0}});
 // Hata olsa da bağlantı kapatılır.
 try {
  // system şeması varsa bu projenin migration'ıyla kurulmuş olmalı; yabancı şemaya dokunulmaz.
  const [schemas]=await db.query("SELECT schema_name FROM information_schema.schemata WHERE schema_name IN ('system','core')");
  // Şema varsa migration kaydı da olmalı.
  if(schemas.length){
   // SequelizeMeta tablosu var mı?
   const [[meta]]=await db.query(`SELECT to_regclass('public."SequelizeMeta"') AS name`);
   // Bizim ilk migration kayıtlı değilse sıfırlama reddedilir.
   const [rows]=meta.name?await db.query(`SELECT 1 FROM public."SequelizeMeta" WHERE name='20261029000100-create-system-identity.js'`):[[]];
   // Bilinmeyen şema: durdur.
   if(!rows.length) throw new Error('Bilinmeyen mevcut system/core şeması; test DB sıfırlanmadı.');
  // Koşul sonu.
  }
  // Salt-ekleme denetim tabloları satır silmeye izin vermez; şemalar bütünüyle düşürülür (yalnız *_test DB).
  // mes (Adım 40) system tablolarına bağlıdır: önce düşürülür, yoksa system CASCADE yalnız FK'leri siler ve tablo kalır.
  await db.query('DROP SCHEMA IF EXISTS mes CASCADE; DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA IF EXISTS production CASCADE; DROP SCHEMA IF EXISTS external CASCADE; DROP SCHEMA IF EXISTS stock CASCADE; DROP SCHEMA IF EXISTS purchasing CASCADE; DROP SCHEMA IF EXISTS sales CASCADE; DROP SCHEMA IF EXISTS accounting CASCADE; DROP SCHEMA IF EXISTS core CASCADE; DROP SCHEMA IF EXISTS system CASCADE; DROP TABLE IF EXISTS public."SequelizeMeta";');
 // Bağlantı kapatılır.
 } finally { await db.close(); }
 // Temiz şemaya migration'lar uygulanır.
 await migrate();
// resetTestDatabase sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon test DB yardımcısı.
 * Güvenlik kilidi: yalnız adı _test ile biten, uygulama DB'sinden farklı, ALLOW_TEST_DB_WRITES=1 verilmiş ve production
 * olmayan DB'de çalışır; mevcut system/core şeması bu projenin migration'ına ait değilse dokunmadan durur.
 * Neden sıfırlama: core.audit_logs ve core.access_logs salt-eklemedir (trigger satır silmeyi reddeder) ve kullanıcılara
 * FK ile bağlıdır; bu yüzden testler sonunda kullanıcı silerek temizlik yapamaz. Her test dosyası başında şemalar
 * düşürülüp migration'lar baştan uygulanır. Bu işlem asla uygulama veya üretim DB'sine karşı çalıştırılmaz.
 */
