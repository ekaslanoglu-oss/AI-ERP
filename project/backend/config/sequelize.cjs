// Migration ayrı komutla, DDL yetkili hesapla çalışır. API başlangıcı migration çalıştırmaz.
// Node'un yol modülü; .env dosyasının mutlak yolunu bulmak için.
const path = require('node:path');
// backend/.env dosyasını process.env içine yükler (sequelize-cli bu dosyayı CommonJS olarak çalıştırır).
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
// ESM uygulamasıyla ortak kullanılan URL doğrulayıcı ve bağlantı ayarları.
const { validateDatabaseUrl, connectionOptions } = require('./values.cjs');
let managedConfig;
// sequelize-cli bu async fonksiyonu çağırıp ortam adına göre yapılandırma alır.
module.exports = async () => {
  // Çalışma ortamı; tanımlı değilse geliştirme ortamı varsayılır.
  const mode = process.env.NODE_ENV || 'development';
  const control=require('./active-state.cjs');
  if(mode!=='test'&&control.enabled(process.env)){
    if(!managedConfig){
      const runtime=control.lock(process.env,'runtime');let operation;
      try{operation=control.lock(process.env,'operation');managedConfig=control.resolve(process.env);}
      catch(e){try{operation?.();}finally{runtime();}throw e;}
      process.once('exit',()=>{try{operation();}finally{runtime();}});
    }
  }else if(mode!=='test')control.checkDisabled(process.env);
  // Yalnız bilinen üç ortama izin verilir; yazım hatası sessizce yanlış DB'ye gitmesin.
  if (!['development', 'test', 'production'].includes(mode)) throw new Error('NODE_ENV geçersiz.');
  // Test ortamında yalnız ayrı test DB'si kullanılır; diğerlerinde önce migration hesabı, yoksa uygulama hesabı.
  const url = mode === 'test' ? process.env.TEST_DATABASE_URL
    // Üretimde DDL yetkili MIGRATION_DATABASE_URL tercih edilir; uygulama hesabı tablo oluşturmamalıdır.
    : (managedConfig?.DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
  // Bağlantı adresi yoksa migration hiç başlamaz.
  if (!url) throw new Error(mode === 'test' ? 'TEST_DATABASE_URL gerekli.' : 'MIGRATION_DATABASE_URL veya DATABASE_URL gerekli.');
  // Adresin geçerli bir PostgreSQL URL'si olduğunu ve DB adı içerdiğini denetler.
  validateDatabaseUrl(url);
  // DB_SSL yalnız 'true' veya 'false' olabilir; başka değer yapılandırma hatasıdır.
  if (process.env.DB_SSL && !['true','false'].includes(process.env.DB_SSL)) throw new Error('DB_SSL geçersiz.');
  // Bağlantı URL'si ile ortak havuz/zaman aşımı/SSL ayarları birleştirilir.
  const config = { url, ...connectionOptions(process.env.DB_SSL === 'true'),
    // Çalışmış migration listesi public."SequelizeMeta" tablosunda tutulur.
    migrationStorage: 'sequelize', migrationStorageTableSchema: 'public', migrationStorageTableName: 'SequelizeMeta',
    // Çalışmış seed listesi public."SequelizeData" tablosunda tutulur.
    seederStorage: 'sequelize', seederStorageTableSchema: 'public', seederStorageTableName: 'SequelizeData' };
  // sequelize-cli'nin beklediği biçim: { ortamAdı: ayarlar }.
  return { [mode]: config };
// Yapılandırma fonksiyonu sonu.
};

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Altyapı / veritabanı şema yönetimi (yalnız migration CLI).
 * Bu dosya sequelize-cli'nin (npm run db:migrate) okuduğu yapılandırmadır; çalışan API bu dosyayı hiç kullanmaz.
 * Mimari karar: Şema değişikliği yalnız ayrı bir komutla ve DDL yetkili hesapla (MIGRATION_DATABASE_URL) yapılır.
 * Uygulama hesabı (DATABASE_URL) tablo oluşturamaz; üretimde sync/alter/force yasaktır.
 * Test ortamında yalnız TEST_DATABASE_URL kullanılır; böylece testler yanlışlıkla gerçek DB'ye migration uygulayamaz.
 * Hangi migration'ların çalıştığı public."SequelizeMeta" tablosunda tutulur; /api/v1/health/ready bu tabloyu okuyarak
 * sistemin hazır olup olmadığına karar verir (bkz. src/config/database-sequelize.js ve foundation.json).
 * Bağlantı ayarları values.cjs ile paylaşılır; uygulama ve migration aynı SSL/zaman aşımı kurallarına uyar.
 */
