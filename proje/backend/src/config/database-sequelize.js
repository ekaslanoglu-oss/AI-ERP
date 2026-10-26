import { Sequelize } from "sequelize";
import { env } from "./environment.js";
export const sequelize = env.databaseUrl ? new Sequelize(env.databaseUrl, { dialect: "postgres", logging: false, dialectOptions: env.nodeEnv === "production" && process.env.DB_SSL === "true" ? { ssl: { require: true, rejectUnauthorized: true } } : {} }) : null;
export async function checkDatabase() { if (!sequelize) return { configured: false, connected: false }; try { await sequelize.authenticate(); return { configured: true, connected: true }; } catch { return { configured: true, connected: false }; } }
