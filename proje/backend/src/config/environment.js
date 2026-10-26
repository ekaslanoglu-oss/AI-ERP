import "dotenv/config";
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT geçersiz");
export const env = Object.freeze({ port, nodeEnv: process.env.NODE_ENV || "development", clientUrl: process.env.CLIENT_URL || "http://localhost:5173", databaseUrl: process.env.DATABASE_URL || "" });
