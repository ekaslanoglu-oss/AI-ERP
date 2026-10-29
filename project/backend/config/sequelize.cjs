// Migration ayrı komutla, DDL yetkili hesapla çalışır. API başlangıcı migration çalıştırmaz.
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { validateDatabaseUrl, connectionOptions } = require('./values.cjs');
module.exports = async () => {
  const mode = process.env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(mode)) throw new Error('NODE_ENV geçersiz.');
  const url = mode === 'test' ? process.env.TEST_DATABASE_URL
    : (process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
  if (!url) throw new Error(mode === 'test' ? 'TEST_DATABASE_URL gerekli.' : 'MIGRATION_DATABASE_URL veya DATABASE_URL gerekli.');
  validateDatabaseUrl(url);
  if (process.env.DB_SSL && !['true','false'].includes(process.env.DB_SSL)) throw new Error('DB_SSL geçersiz.');
  const config = { url, ...connectionOptions(process.env.DB_SSL === 'true'),
    migrationStorage: 'sequelize', migrationStorageTableSchema: 'public', migrationStorageTableName: 'SequelizeMeta',
    seederStorage: 'sequelize', seederStorageTableSchema: 'public', seederStorageTableName: 'SequelizeData' };
  return { [mode]: config };
};
