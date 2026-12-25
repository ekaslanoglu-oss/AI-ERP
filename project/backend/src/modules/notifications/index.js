// Bildirimler (K-134): zildeki uyarılar.
import { requireSession } from '../auth/index.js';
import { buildSources } from './sources.js';
import { createNotifications } from './service.js';
import { createNotificationsRouter } from './routes.js';
export { createNotifications,markReadInput,sortAlerts } from './service.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildNotificationsRouter({db,guard,authenticate}) {
 return createNotificationsRouter(createNotifications(db,buildSources(db)),{guard,authenticate,requireSession});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: notifications modülü / public arayüz. Yalnız bildirim listesi ve "okundu" UYGULANDI; tercihler, görevler ve iç talepler PLANLANDI (contract.json).
 */
