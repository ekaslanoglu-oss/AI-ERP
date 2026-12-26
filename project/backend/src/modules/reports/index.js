// Raporlar (K-137): termin, üretim, kalite, tedarikçi, stok.
import { REPORTS } from './sources.js';
import { createReports } from './service.js';
import { createReportsRouter } from './routes.js';
export { REPORT_PERMISSIONS } from './policies.js';
export { createReports } from './service.js';
// Katmanları bağlayıp hazır Express router döndürür.
export const buildReportsRouter=({db,guard,authenticate,requirePermission})=>createReportsRouter(createReports(db,REPORTS),{guard,authenticate,requirePermission});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: reports modülü / public arayüz. Beş standart rapor UYGULANDI; saklanan rapor işleri (report-jobs) PLANLANDI (contract.json).
 */
