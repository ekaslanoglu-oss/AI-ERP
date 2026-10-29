import test from 'node:test';
import assert from 'node:assert/strict';
import { Sequelize } from 'sequelize';
import settings from '../../config/values.cjs';
import { initModels } from '../../src/models/index.js';
import { withTransaction } from '../../src/core/transaction.js';

test('Configuration rejects invalid values without echoing secret URLs', () => {
  for (const input of [{ PORT: '0' }, { PORT: 'abc' }, { DB_SSL: 'yes' }, { CLIENT_URL: 'https://site.test/path' }, { NODE_ENV: 'production' }]) {
    assert.throws(() => settings.readEnvironment(input));
  }
  assert.throws(() => settings.readEnvironment({ DATABASE_URL: 'mysql://secret:password@host/db' }), error => !error.message.includes('password'));
});
test('TLS setting is honored in development and verifies certificates', () => {
  const env = settings.readEnvironment({ DB_SSL: 'true' });
  assert.equal(settings.connectionOptions(env.ssl).dialectOptions.ssl.rejectUnauthorized, true);
  assert.equal(env.clientOrigins[0], 'http://localhost:5173');
});
test('Only implemented models register; multiple calls do not duplicate associations', async () => {
  const db = new Sequelize('postgresql://test@localhost/unused_test', { logging: false });
  try {
    const first = initModels(db), second = initModels(db);
    assert.deepEqual(Object.keys(first).sort(), ['LoginAttempt', 'Permission', 'Role', 'RolePermission', 'Session', 'User', 'UserRole']);
    assert.equal(first.User, second.User);
    assert.equal(first.User.associations.roles.target, first.Role);
    assert.equal(first.Role.associations.permissions.target, first.Permission);
    assert.equal(first.User.getTableName().schema, 'system');
  } finally { await db.close(); }
});
test('Large BIGINT stays a string and hashes never appear in User JSON', async () => {
  const db = new Sequelize('postgresql://test@localhost/unused_test', { logging: false });
  try {
    const { User } = initModels(db);
    const user = User.build({ id: '9007199254740993', email: ' EMRE@EXAMPLE.TEST ', full_name: 'Emre',
      password_hash: 'not-a-real-password-hash', pin_hash: 'private-pin-hash' });
    assert.equal(user.id, '9007199254740993'); assert.equal(user.email, 'emre@example.test');
    const json = JSON.stringify(user); assert.ok(!json.includes('hash')); assert.ok(!json.includes('private-pin'));
    await user.validate();
    await assert.rejects(User.build({ email: 'bad', full_name: ' ', password_hash: 'short' }).validate());
  } finally { await db.close(); }
});
test('Workflow joins caller transaction; rollback error propagates', async () => {
  const transaction = { finished: undefined };
  const orm = { transaction: () => { throw new Error('Second transaction must not open'); } };
  assert.equal(await withTransaction(orm, async current => current, transaction), transaction);
  await assert.rejects(withTransaction({ transaction: async work => work(transaction) }, async () => { throw new Error('business failure'); }), /business failure/);
});
