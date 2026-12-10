// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Migration CLI'yi ayrı süreç olarak çalıştırmak için.
import { spawn } from 'node:child_process';
// file:// URL'sini dosya yoluna çevirmek için.
import { fileURLToPath } from 'node:url';
// Gerçek test DB bağlantısı.
import { Sequelize } from 'sequelize';
// .env dosyasını yüklemek için.
import dotenv from 'dotenv';
// Ortak bağlantı ayarları.
import settings from '../../config/values.cjs';
// Model kayıt fonksiyonu.
import { initModels } from '../../src/models/index.js';
// backend klasörünün yolu.
const backend = fileURLToPath(new URL('../../', import.meta.url));
// backend/.env yüklenir.
dotenv.config({ path: backend + '.env' });
// Test DB adresi.
const url = process.env.TEST_DATABASE_URL;
settings.validateLocalDatabaseUrl(url);
// Güvenlik kilidi: '_test' ile biten DB, açık yazma izni ve üretim dışı ortam gerekli.
if (!url || !decodeURIComponent(new URL(url).pathname).endsWith('_test') || process.env.ALLOW_TEST_DB_WRITES !== '1' || process.env.NODE_ENV === 'production') {
  // Koşullar sağlanmazsa test hiç başlamaz.
  throw new Error('Test için ayrı *_test DB, TEST_DATABASE_URL ve ALLOW_TEST_DB_WRITES=1 gerekli. Production yasak.');
// Koşul sonu.
}
// Test DB'si uygulama veya migration DB'siyle aynı olamaz.
if (url === process.env.DATABASE_URL || url === process.env.MIGRATION_DATABASE_URL) {
  // Aynıysa test durdurulur.
  throw new Error('Test DB uygulama veya migration DBsi ile aynı olamaz.');
// Koşul sonu.
}
// Test DB bağlantısı.
const db = new Sequelize(url, settings.connectionOptions(process.env.DB_SSL === 'true'));
// Modeller kaydedilir.
const models = initModels(db);
// Senaryoyu bilinçli geri almak için kullanılan özel hata.
const rollback = new Error('TEST_ROLLBACK');
// İşi transaction içinde çalıştırır ve sonunda her zaman geri alır (DB'de iz kalmaz).
async function scenario(work) {
  // İş bittikten sonra özel hata fırlatılarak ROLLBACK yaptırılır.
  try { await db.transaction(async transaction => { await work(transaction); throw rollback; }); }
  // Beklenen geri alma hatası yutulur; başka hata test hatasıdır.
  catch (error) { if (error !== rollback) throw error; }
// scenario sonu.
}
// sequelize-cli komutunu test DB'sine karşı çalıştırır ve çıktısını döndürür.
function cli(command) {
  // CLI bitince çözülen Promise.
  return new Promise((resolve, reject) => {
    // CLI ayrı süreçte, backend klasöründe başlatılır.
    const child = spawn(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', command, '--options-path', '.sequelizerc.cjs'], {
      // Test modu; gerçek DB adresleri boşaltılır; çıktı toplanır.
      cwd: backend, env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: '', MIGRATION_DATABASE_URL: '' }, stdio: ['ignore','pipe','pipe'],
    // spawn sonu.
    });
    // Standart çıktı ve hata akışları birleştirilir.
    let output = ''; child.stdout.on('data', b => output += b); child.stderr.on('data', b => output += b);
    // Başlatma hatası veya sıfır dışı çıkış kodu genel bir hata mesajına çevrilir (adres sızmasın).
    child.on('error', reject); child.on('close', code => code === 0 ? resolve(output) : reject(new Error('Migration CLI başarısız. Bağlantı ve migration ayarlarını kontrol edin.')));
  // Promise sonu.
  });
// cli sonu.
}
// Ana test: PostgreSQL temel entegrasyonu.
test('PostgreSQL foundation integration', async t => {
  // Test sonunda bağlantı kapatılır.
  t.after(() => db.close());
  // Ön kontrol için ayrı geçici bağlantı.
  const preflight = new Sequelize(url, settings.connectionOptions(process.env.DB_SSL === 'true'));
  // Ön kontrol bağlantısı her durumda kapatılır.
  try {
  // DB'de system şeması var mı?
  const [schemas] = await preflight.query("SELECT schema_name FROM information_schema.schemata WHERE schema_name='system'");
  // Varsa, bu projenin migration'ıyla oluşturulmuş olmalı.
  if (schemas.length) {
    // Çalışmış migration listesi okunur.
    const [meta] = await preflight.query('SELECT name FROM public."SequelizeMeta"');
    // Bizim ilk migration listede yoksa yabancı şemaya dokunulmaz.
    assert.ok(meta.some(row => row.name === '20261029000100-create-system-identity.js'), 'Bilinmeyen mevcut system şeması; dokunulmadı.');
  // Koşul sonu.
  }
  // Ön kontrol bağlantısı kapatılır.
  } finally { await preflight.close(); }
  // CLI başlamadan ön inceleme bağlantısı kapatılır.
  // Migration iki kez çalıştırılır; ikincisi hiçbir şey yapmamalı (tekrar çalıştırma güvenli).
  await cli('db:migrate'); await cli('db:migrate');
  // Çalışmış migration listesi okunur.
  const [meta] = await db.query('SELECT name FROM public."SequelizeMeta"');
  // İlk migration tam bir kez kayıtlı olmalı.
  assert.equal(meta.filter(row => row.name === '20261029000100-create-system-identity.js').length, 1);
  // Aynı readiness SQL sorgusunu gerçek PostgreSQL motorunda doğrula.
  const [tables] = await db.query('SELECT to_regclass(name) AS target FROM unnest(ARRAY[:names]::text[]) AS name', {
    // Beş kimlik tablosu sorgulanır.
    replacements: { names: ['system.users','system.roles','system.permissions','system.user_roles','system.role_permissions'] },
  // query sonu.
  });
  // Beş satır gelmeli ve hepsi var olmalı.
  assert.equal(tables.length, 5); assert.ok(tables.every(row => row.target));
  // Kullanılacak modeller.
  const { User, Role, Permission, UserRole, RolePermission } = models;
  // Verilen transaction'da sahte özetli test kullanıcısı oluşturan yardımcı.
  const createUser = (transaction, email = 'fixture@example.test') => User.create({ email, full_name: 'Test kullanıcısı', password_hash: 'fixture-not-a-login-password-hash' }, { transaction });
  // Alt test: ilişkiler çalışır ve varsayılan kapsam gizliliği korur.
  await t.test('Associations and default scope preserve privacy', () => scenario(async transaction => {
    // Kullanıcı ve rol oluşturulur.
    const user = await createUser(transaction), role = await Role.create({ code: 'test_operator', name: 'Test operatör' }, { transaction });
    // İzin oluşturulur.
    const permission = await Permission.create({ code: 'test.production.read', description: 'Test izni' }, { transaction });
    // Rol kullanıcıya atanır.
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    // İzin role bağlanır.
    await RolePermission.create({ role_id: role.id, permission_id: permission.id }, { transaction });
    // Kullanıcı rolleri ve izinleriyle birlikte okunur.
    const loaded = await User.findByPk(user.id, { include: [{ model: Role, as: 'roles', include: [{ model: Permission, as: 'permissions' }] }], transaction });
    // İlişki zinciri doğru izni getirmeli.
    assert.equal(loaded.roles[0].permissions[0].code, 'test.production.read');
    // Varsayılan kapsamda parola özeti okunmamalı.
    assert.equal(loaded.getDataValue('password_hash'), undefined);
    // withCredentials kapsamıyla okunur.
    const credentials = await User.scope('withCredentials').findByPk(user.id, { transaction });
    // Özet okunmuş olmalı ama JSON'a çıkmamalı.
    assert.ok(credentials.getDataValue('password_hash')); assert.ok(!JSON.stringify(credentials).includes('fixture-not-a-login'));
    // ID string olmalı.
    assert.equal(typeof loaded.id, 'string');
  // Alt test sonu.
  }));
  // Alt test: tekillik, yabancı anahtar ve CHECK kısıtları geçersiz yazmaları reddeder.
  await t.test('Unique constraints, FK and CHECK reject invalid writes', () => scenario(async transaction => {
    // Kullanıcı ve rol oluşturulur.
    const user = await createUser(transaction), role = await Role.create({ code: 'test_role', name: 'Test' }, { transaction });
    // Rol atanır.
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    // Her denemeyi iç içe transaction'da (savepoint) çalıştırır; hata dış transaction'ı bozmaz.
    const attempt = work => db.transaction({ transaction }, work);
    // Aynı e-posta (büyük harf/boşluklu yazılsa da) ikinci kez eklenemez.
    await assert.rejects(attempt(inner => createUser(inner, ' FIXTURE@EXAMPLE.TEST ')), { name: 'SequelizeUniqueConstraintError' });
    // Aynı rol aynı kullanıcıya ikinci kez atanamaz.
    await assert.rejects(attempt(inner => UserRole.create({ user_id: user.id, role_id: role.id }, { transaction: inner })), { name: 'SequelizeUniqueConstraintError' });
    // Olmayan role atama yapılamaz (yabancı anahtar).
    await assert.rejects(attempt(inner => UserRole.create({ user_id: user.id, role_id: '9007199254740993' }, { transaction: inner })), { name: 'SequelizeForeignKeyConstraintError' });
    // İzin sürümü 0 yapılamaz (CHECK ihlali, kod 23514).
    await assert.rejects(attempt(inner => db.query('UPDATE system.users SET permission_version=0 WHERE id=:id', { replacements: { id: user.id }, transaction: inner })), error => error.original?.code === '23514');
    // Rol ataması olan kullanıcı silinemez (FK/RESTRICT ihlali).
    await assert.rejects(attempt(inner => User.destroy({ where: { id: user.id }, transaction: inner })), error => { assert.ok(['23503', '23001'].includes(error.original?.code), 'Foreign key or RESTRICT violation required'); return true; });
  // Alt test sonu.
  }));
  // Alt test: eski sürümlü kayıt, başka bir güncellemenin üzerine yazamaz (iyimser kilit).
  await t.test('Stale model version cannot overwrite another update', () => scenario(async transaction => {
    // Kullanıcı oluşturulur.
    const user = await createUser(transaction);
    // Aynı kayıt iki kez okunur (iki ayrı kullanıcı gibi).
    const first = await User.findByPk(user.id, { transaction }); const second = await User.findByPk(user.id, { transaction });
    // Birincisi güncellenir; sürüm artar.
    await first.update({ full_name: 'Birinci güncelleme' }, { transaction });
    // İkincisi eski sürümle güncellemeye çalışınca reddedilmeli.
    await assert.rejects(second.update({ full_name: 'Eski sürüm' }, { transaction }), { name: 'SequelizeOptimisticLockError' });
  // Alt test sonu.
  }));
  // Alt test: geri alma yarım kayıt bırakmaz.
  await t.test('Rollback leaves no partial user or role link', async () => {
    // Test e-postası.
    const email = 'rollback@example.test';
    // Kullanıcı oluşturulup transaction geri alınır.
    await scenario(async transaction => { await createUser(transaction, email); });
    // Kullanıcı DB'de olmamalı.
    assert.equal(await User.count({ where: { email } }), 0);
  // Alt test sonu.
  });
// Ana test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi — veri temeli (gerçek PostgreSQL gerekir).
 * Migration'ın gerçek DB'de çalıştığını ve iki kez çalıştırılınca bir şey bozmadığını, hazırlık sorgusunun gerçek motorda
 * doğru sonuç verdiğini, ilişkilerin ve gizlilik kapsamının çalıştığını, tekillik/yabancı anahtar/CHECK kısıtlarının
 * geçersiz yazmayı reddettiğini (RESTRICT dahil), iyimser kilidin eski sürümle yazmayı engellediğini ve geri almanın yarım
 * kayıt bırakmadığını doğrular. Senaryolar transaction içinde çalışıp geri alındığı için DB'de iz bırakmaz.
 * Bilinmeyen bir system şeması varsa dokunmadan durur. Yalnız ayrı *_test DB'sinde çalışır.
 */
