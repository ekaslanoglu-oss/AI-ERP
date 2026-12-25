// Ortak uyarı yardımcıları.
import { alertQuery,joinText } from '../../core/alerts.js';
// Tezgâh uyarıları (K-134): giderilmemiş arızalar.
export function createMachineAlerts(db) {
 const query=alertQuery(db);
 return Object.freeze({
  async breakdowns() {
   const rows=await query(`SELECT o.id::text AS id,o.number,o.status,m.code AS machine_code,m.name AS machine_name,left(o.description,160) AS description,
    to_char(o.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM system.maintenance_orders o JOIN system.machines m ON m.id=o.machine_id WHERE o.kind='breakdown' AND o.status IN ('open','in_progress') ORDER BY o.id DESC`);
   return rows.map(row=>({key:`breakdown:${row.id}`,type:'breakdown',severity:'danger',title:row.status==='open'?'Tezgâh arızalı':'Tezgâh arızalı, onarılıyor',
    text:joinText([row.machine_code,row.machine_name].filter(Boolean).join(' '),row.number,row.description),date:row.date}));
  },
 });
}
