// Raporları hazırlayan modüller (yalnız public index.js).
import { deliveryReport } from '../sales/index.js';
import { productionReport } from '../production/index.js';
import { qualityReport } from '../quality/index.js';
import { supplierReport } from '../purchasing/index.js';
import { stockReport } from '../stock/index.js';
// Adres → rapor okuyucusu (transaction, dönem, {people}).
export const REPORTS=Object.freeze({delivery:deliveryReport,production:productionReport,quality:qualityReport,suppliers:supplierReport,stock:stockReport});
