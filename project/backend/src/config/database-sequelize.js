// Sequelize ORM sınıfı.
import { Sequelize } from 'sequelize';
// foundation.json dosyasını okumak için.
import { readFileSync } from 'node:fs';
// Doğrulanmış ortam ayarları (DB adresi, SSL).
import { env } from './environment.js';
// Ortak bağlantı ayarları (CommonJS modülü varsayılan dışa aktarım olarak gelir).
import settings from '../../config/values.cjs';
// Uygulanmış modelleri kaydeden fonksiyon.
import { initModels } from '../models/index.js';
// Hazırlık kontrolünün beklediği son migration adı ve tablo listesi.
const foundation = JSON.parse(readFileSync(new URL('./foundation.json', import.meta.url), 'utf8'));
// Tek bağlantı havuzu; DB adresi yoksa null (DB'siz çalışma/test).
export const sequelize = env.databaseUrl ? new Sequelize(env.databaseUrl, settings.connectionOptions(env.ssl)) : null;
// Yalnız tanımlar kaydedilir. initModels DB bağlantısı veya tablo oluşturma yapmaz.
export const models = sequelize ? initModels(sequelize) : null;
// DB'ye bağlanılabiliyor mu? (canlılık kontrolü)
export async function checkDatabase() {
  // DB yapılandırılmamışsa bağlantı denenmez.
  if (!sequelize) return { configured: false, connected: false };
  // Basit bir doğrulama sorgusuyla bağlantı test edilir.
  try { await sequelize.authenticate(); return { configured: true, connected: true }; }
  // Hata ayrıntısı (adres/parola içerebilir) dışarı verilmez.
  catch { return { configured: true, connected: false }; }
// checkDatabase sonu.
}
// DB bağlı ve gerekli migration'lar uygulanmış mı? (hazırlık kontrolü)
export async function checkReadiness() {
  // Önce bağlantı kontrol edilir.
  const result = await checkDatabase();
  // Bağlantı yoksa migration da hazır sayılmaz.
  if (!result.connected) return { ...result, migrationsReady: false };
  // Sorgu hatası da "hazır değil" demektir.
  try {
    // Beklenen son migration SequelizeMeta tablosunda kayıtlı mı? (parametreli sorgu)
    const [meta] = await sequelize.query('SELECT name FROM public."SequelizeMeta" WHERE name = :name', {
      // :name yerine foundation.json'daki migration adı güvenli şekilde konur.
      replacements: { name: foundation.migration },
    // query sonu.
    });
    // Beklenen her tablo için to_regclass ile varlığı sorgulanır (yoksa NULL döner).
    const [tables] = await sequelize.query('SELECT to_regclass(name) AS target FROM unnest(ARRAY[:names]::text[]) AS name', {
      // :names yerine foundation.json'daki tablo listesi konur.
      replacements: { names: foundation.tables },
    // query sonu.
    });
    // Migration kayıtlı ve tüm tablolar mevcutsa hazır.
    return { ...result, migrationsReady: meta.length === 1 && tables.length === foundation.tables.length && tables.every(row => row.target) };
  // Örn. SequelizeMeta hiç yoksa hazır değil.
  } catch { return { ...result, migrationsReady: false }; }
// checkReadiness sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Altyapı / veritabanı bağlantısı ve hazırlık kontrolü.
 * Uygulamanın tek Sequelize bağlantı havuzunu oluşturur ve modelleri bir kez kaydeder (tablo oluşturmaz).
 * Tüm modüller DB'ye bu havuz üzerinden erişir; ikinci bir pg havuzu açılmaz (transaction tutarlılığı için şart).
 * checkDatabase: bağlantı var mı. checkReadiness: foundation.json'daki son migration SequelizeMeta'da kayıtlı mı ve
 * beklenen tüm tablolar mevcut mu. Bu yüzden her yeni migration'da foundation.json güncellenmelidir; aksi halde eksik
 * migration'la açılan sunucu "hazır" görünür.
 * DB adresi verilmezse sequelize ve models null olur; uygulama DB'siz modda ayağa kalkar, auth 503 döner.
 */
