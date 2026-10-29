import { Sequelize } from 'sequelize';
import { readFileSync } from 'node:fs';
import { env } from './environment.js';
import settings from '../../config/values.cjs';
import { initModels } from '../models/index.js';
const foundation = JSON.parse(readFileSync(new URL('./foundation.json', import.meta.url), 'utf8'));
export const sequelize = env.databaseUrl ? new Sequelize(env.databaseUrl, settings.connectionOptions(env.ssl)) : null;
// Yalnız tanımlar kaydedilir. initModels DB bağlantısı veya tablo oluşturma yapmaz.
export const models = sequelize ? initModels(sequelize) : null;
export async function checkDatabase() {
  if (!sequelize) return { configured: false, connected: false };
  try { await sequelize.authenticate(); return { configured: true, connected: true }; }
  catch { return { configured: true, connected: false }; }
}
export async function checkReadiness() {
  const result = await checkDatabase();
  if (!result.connected) return { ...result, migrationsReady: false };
  try {
    const [meta] = await sequelize.query('SELECT name FROM public."SequelizeMeta" WHERE name = :name', {
      replacements: { name: foundation.migration },
    });
    const [tables] = await sequelize.query('SELECT to_regclass(name) AS target FROM unnest(ARRAY[:names]::text[]) AS name', {
      replacements: { names: foundation.tables },
    });
    return { ...result, migrationsReady: meta.length === 1 && tables.length === foundation.tables.length && tables.every(row => row.target) };
  } catch { return { ...result, migrationsReady: false }; }
}
