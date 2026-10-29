import { app } from './app.js';
import { env } from './config/environment.js';
import { sequelize } from './config/database-sequelize.js';
const server = app.listen(env.port, () => console.log(`ERP API ${env.port} portunda çalışıyor.`));
let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return; shuttingDown = true;
  const deadline = setTimeout(() => { console.error('Kapanış zaman aşımı.'); process.exit(1); }, 10000);
  deadline.unref();
  server.close(async error => {
    try { if (sequelize) await sequelize.close(); clearTimeout(deadline); process.exit(error ? 1 : 0); }
    catch { console.error('Veritabanı bağlantısı kapatılamadı.'); process.exit(1); }
  });
  server.closeIdleConnections?.();
}
server.on('error', () => { console.error('HTTP sunucusu başlatılamadı. Port kullanımını kontrol edin.'); process.exit(1); });
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
