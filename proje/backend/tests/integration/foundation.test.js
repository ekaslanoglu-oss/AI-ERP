import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import settings from '../../config/values.cjs';
import { initModels } from '../../src/models/index.js';
const backend = fileURLToPath(new URL('../../', import.meta.url));
dotenv.config({ path: backend + '.env' });
const url = process.env.TEST_DATABASE_URL;
if (!url || !decodeURIComponent(new URL(url).pathname).endsWith('_test') || process.env.ALLOW_TEST_DB_WRITES !== '1' || process.env.NODE_ENV === 'production') {
  throw new Error('Test için ayrı *_test DB, TEST_DATABASE_URL ve ALLOW_TEST_DB_WRITES=1 gerekli. Production yasak.');
}
if (url === process.env.DATABASE_URL || url === process.env.MIGRATION_DATABASE_URL) {
  throw new Error('Test DB uygulama veya migration DBsi ile aynı olamaz.');
}
const db = new Sequelize(url, settings.connectionOptions(process.env.DB_SSL === 'true'));
const models = initModels(db);
const rollback = new Error('TEST_ROLLBACK');
async function scenario(work) {
  try { await db.transaction(async transaction => { await work(transaction); throw rollback; }); }
  catch (error) { if (error !== rollback) throw error; }
}
function cli(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', command], {
      cwd: backend, env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: '', MIGRATION_DATABASE_URL: '' }, stdio: ['ignore','pipe','pipe'],
    });
    let output = ''; child.stdout.on('data', b => output += b); child.stderr.on('data', b => output += b);
    child.on('error', reject); child.on('close', code => code === 0 ? resolve(output) : reject(new Error('Migration CLI başarısız. Bağlantı ve migration ayarlarını kontrol edin.')));
  });
}
test('PostgreSQL foundation integration', async t => {
  t.after(() => db.close());
  const preflight = new Sequelize(url, settings.connectionOptions(process.env.DB_SSL === 'true'));
  try {
  const [schemas] = await preflight.query("SELECT schema_name FROM information_schema.schemata WHERE schema_name='system'");
  if (schemas.length) {
    const [meta] = await preflight.query('SELECT name FROM public."SequelizeMeta"');
    assert.ok(meta.some(row => row.name === '20261029000100-create-system-identity.js'), 'Bilinmeyen mevcut system şeması; dokunulmadı.');
  }
  } finally { await preflight.close(); }
  // CLI başlamadan ön inceleme bağlantısı kapatılır.
  await cli('db:migrate'); await cli('db:migrate');
  const [meta] = await db.query('SELECT name FROM public."SequelizeMeta"');
  assert.equal(meta.filter(row => row.name === '20261029000100-create-system-identity.js').length, 1);
  // Aynı readiness SQL sorgusunu gerçek PostgreSQL motorunda doğrula.
  const [tables] = await db.query('SELECT to_regclass(name) AS target FROM unnest(ARRAY[:names]::text[]) AS name', {
    replacements: { names: ['system.users','system.roles','system.permissions','system.user_roles','system.role_permissions'] },
  });
  assert.equal(tables.length, 5); assert.ok(tables.every(row => row.target));
  const { User, Role, Permission, UserRole, RolePermission } = models;
  const createUser = (transaction, email = 'fixture@example.test') => User.create({ email, full_name: 'Test kullanıcısı', password_hash: 'fixture-not-a-login-password-hash' }, { transaction });
  await t.test('Associations and default scope preserve privacy', () => scenario(async transaction => {
    const user = await createUser(transaction), role = await Role.create({ code: 'test_operator', name: 'Test operatör' }, { transaction });
    const permission = await Permission.create({ code: 'test.production.read', description: 'Test izni' }, { transaction });
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    await RolePermission.create({ role_id: role.id, permission_id: permission.id }, { transaction });
    const loaded = await User.findByPk(user.id, { include: [{ model: Role, as: 'roles', include: [{ model: Permission, as: 'permissions' }] }], transaction });
    assert.equal(loaded.roles[0].permissions[0].code, 'test.production.read');
    assert.equal(loaded.getDataValue('password_hash'), undefined);
    const credentials = await User.scope('withCredentials').findByPk(user.id, { transaction });
    assert.ok(credentials.getDataValue('password_hash')); assert.ok(!JSON.stringify(credentials).includes('fixture-not-a-login'));
    assert.equal(typeof loaded.id, 'string');
  }));
  await t.test('Unique constraints, FK and CHECK reject invalid writes', () => scenario(async transaction => {
    const user = await createUser(transaction), role = await Role.create({ code: 'test_role', name: 'Test' }, { transaction });
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    const attempt = work => db.transaction({ transaction }, work);
    await assert.rejects(attempt(inner => createUser(inner, ' FIXTURE@EXAMPLE.TEST ')), { name: 'SequelizeUniqueConstraintError' });
    await assert.rejects(attempt(inner => UserRole.create({ user_id: user.id, role_id: role.id }, { transaction: inner })), { name: 'SequelizeUniqueConstraintError' });
    await assert.rejects(attempt(inner => UserRole.create({ user_id: user.id, role_id: '9007199254740993' }, { transaction: inner })), { name: 'SequelizeForeignKeyConstraintError' });
    await assert.rejects(attempt(inner => db.query('UPDATE system.users SET permission_version=0 WHERE id=:id', { replacements: { id: user.id }, transaction: inner })), error => error.original?.code === '23514');
    await assert.rejects(attempt(inner => User.destroy({ where: { id: user.id }, transaction: inner })), error => { assert.ok(['23503', '23001'].includes(error.original?.code), 'Foreign key or RESTRICT violation required'); return true; });
  }));
  await t.test('Stale model version cannot overwrite another update', () => scenario(async transaction => {
    const user = await createUser(transaction);
    const first = await User.findByPk(user.id, { transaction }); const second = await User.findByPk(user.id, { transaction });
    await first.update({ full_name: 'Birinci güncelleme' }, { transaction });
    await assert.rejects(second.update({ full_name: 'Eski sürüm' }, { transaction }), { name: 'SequelizeOptimisticLockError' });
  }));
  await t.test('Rollback leaves no partial user or role link', async () => {
    const email = 'rollback@example.test';
    await scenario(async transaction => { await createUser(transaction, email); });
    assert.equal(await User.count({ where: { email } }), 0);
  });
});
