import { Transaction } from 'sequelize';
import { HttpError } from '../../core/http-error.js';
import { reportPeriod } from '../../core/report.js';
import { REPORT_PERMISSIONS } from './policies.js';
// Raporu tek anlık görüntüden okur (REPEATABLE READ): özet ile tablolar, arada kayıt eklense de birbirini tutar.
export const createReports=(db,reports)=>Object.freeze({
 async read(actor,key,query) {
  if(!Object.hasOwn(reports,key)) throw new HttpError(404,'NOT_FOUND');
  const period=reportPeriod(query), people=actor.permissions.includes(REPORT_PERMISSIONS.people);
  return db.transaction({isolationLevel:Transaction.ISOLATION_LEVELS.REPEATABLE_READ},async t=>({report:key,...period,generated_at:new Date().toISOString(),...await reports[key](t,period,{people})}));
 },
});
