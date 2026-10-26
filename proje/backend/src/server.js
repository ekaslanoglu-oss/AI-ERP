import { app } from "./app.js";
import { env } from "./config/environment.js";
import { sequelize } from "./config/database-sequelize.js";
const server = app.listen(env.port, () => console.log(`ERP API: http://localhost:${env.port}/api/health`));
async function shutdown() { server.close(async () => { if (sequelize) await sequelize.close(); process.exit(0); }); }
process.on("SIGINT", shutdown); process.on("SIGTERM", shutdown);
