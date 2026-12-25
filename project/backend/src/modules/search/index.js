// Genel arama (K-135): üst çubuktaki kutu.
import { requireSession } from '../auth/index.js';
import { buildSources } from './sources.js';
import { createSearch } from './service.js';
import { createSearchRouter } from './routes.js';
export { createSearch } from './service.js';
// Katmanları bağlayıp hazır Express router döndürür.
export const buildSearchRouter=({db,guard,authenticate})=>createSearchRouter(createSearch(buildSources(db)),{guard,authenticate,requireSession});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: search modülü / public arayüz. Kayıt araması UYGULANDI; kayıtlı süzgeçler PLANLANDI (contract.json).
 */
