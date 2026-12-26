import { alertQuery,joinText,trDate } from '../../core/alerts.js';
import { settingSql } from '../../core/app-settings.js';
import { STAFF_PERMISSIONS } from './policies.js';
import { PERSON_STATUS } from './trainings.js';
const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const STATES={expired:{type:'training_overdue',severity:'danger',title:'Eğitimin süresi geçti'},expiring:{type:'training_due',severity:'warning',title:'Eğitimin süresi yaklaşıyor'},
 missing:{type:'training_missing',severity:'warning',title:'Zorunlu eğitimi almayan var'}};
// Eğitim uyarıları (K-140). Eğitime bağlı olanlar sorumlusuna ve eğitim yönetenlere gider; record_id: açılacak eğitim.
export function createTrainingAlerts(db) {
 const query=alertQuery(db);
 const mine=actor=>({actorId:actor.id,manager:actor.permissions.includes(STAFF_PERMISSIONS.trainingsManage)});
 return Object.freeze({
  // Yapılmış, değerlendirme günü gelmiş eğitim ve tarihi geçmiş plan.
  async trainings(actor) {
   const rows=await query(`SELECT x.* FROM (SELECT tr.id::text AS id,tr.number,tp.name AS topic,rs.full_name AS responsible,tr.status,
     to_char(CASE WHEN tr.status='planned' THEN tr.planned_on ELSE tr.held_on+${settingSql('training_evaluation_days')} END,'YYYY-MM-DD') AS date
    FROM system.trainings tr JOIN system.training_topics tp ON tp.id=tr.topic_id JOIN system.staff rs ON rs.id=tr.responsible_staff_id
    WHERE (:manager OR rs.user_id=CAST(:actorId AS bigint)) AND ((tr.status='planned' AND tr.planned_on<${TODAY})
     OR (tr.status='completed' AND tr.evaluated_at IS NULL AND tr.held_on+${settingSql('training_evaluation_days')}<=${TODAY}))) x ORDER BY x.date,x.id`,mine(actor));
   return rows.map(row=>row.status==='planned'
    ?{key:`training-plan:${row.id}:${row.date}`,type:'training_plan',severity:'warning',title:'Planlanan eğitimin günü geçti',text:joinText(row.number,row.topic,'plan '+trDate(row.date)),date:row.date,record_id:row.id}
    :{key:`training-evaluation:${row.id}:${row.date}`,type:'training_evaluation',severity:'warning',title:'Eğitim işe yaradı mı? Değerlendirme bekliyor',text:joinText(row.number,row.topic,'sorumlu '+row.responsible),date:row.date,record_id:row.id});
  },
  // Konu başına tek uyarı (kişi kişi değil). Yeni kişi eklenince anahtar değişir. İleri bir güne yazılmış kişi sayılmaz: planı var.
  async repeats() {
   const rows=await query(`SELECT x.topic_id::text AS id,x.topic_name AS topic,x.state,count(*)::int AS people,max(x.staff_id)::text AS last_staff,to_char(min(x.valid_until),'YYYY-MM-DD') AS first_on,
     to_char(max(x.valid_until),'YYYY-MM-DD') AS last_on FROM (${PERSON_STATUS}) x WHERE x.state IN ('expired','expiring','missing') AND (x.next_on IS NULL OR x.next_on<${TODAY})
    GROUP BY x.topic_id,x.topic_name,x.state ORDER BY first_on NULLS LAST,topic`);
   return rows.map(row=>{const alert=STATES[row.state];
    return {key:`${alert.type.replace('_','-')}:${row.id}:${row.people}:${row.last_on??row.last_staff}`,...alert,text:joinText(row.topic,row.people+' kişi',row.first_on&&(row.people>1?'ilki ':'')+trDate(row.first_on)),date:row.first_on};});
  },
 });
}
