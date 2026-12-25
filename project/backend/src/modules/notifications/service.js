// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
import { ALERT_LIMIT } from '../../core/alerts.js';
import { runCommand } from '../../core/command.js';
import { bad,onlyQuery,plainBody } from '../../core/validation.js';
// Tek istekte okundu yapılabilecek en çok bildirim.
export const MAX_READ_KEYS=3000;
const ORDER={danger:0,warning:1,info:2};
// Acil olan önce; aynı acillikte tarihi eski olan önce.
export const sortAlerts=items=>[...items].sort((a,b)=>ORDER[a.severity]-ORDER[b.severity]||(a.date??'9999').localeCompare(b.date??'9999')||a.key.localeCompare(b.key));
// {keys:[…]}: ekranda görünen bildirimlerin anahtarları.
export function markReadInput(body) {
 plainBody(body,['keys']);
 if(!Array.isArray(body.keys) || !body.keys.length || body.keys.length>MAX_READ_KEYS || body.keys.some(key=>typeof key!=='string' || !key || key.length>200)) throw bad('INVALID_KEYS');
 return [...new Set(body.keys)];
}
// Bildirim servisi: uyarılar kayıtlardan o anda bulunur; yalnız "okundu" bilgisi saklanır.
export function createNotifications(db,sources,{logger=console}={}) {
 // Kişinin izinli kaynaklarındaki uyarılar. Bir kaynak okunamazsa diğerleri yine gelir ve hangisinin alınamadığı söylenir.
 async function collect(actor) {
  const {permissions}=actor;
  const items=[],failed=[];let truncated=false;
  // Sırayla: tek bağlantı kullanır, yoğun saatte havuzu doldurmaz.
  for(const [name,codes,read] of sources) {
   if(!codes.some(code=>permissions.includes(code))) continue;
   try {
    const found=await read(actor);
    if(found.length>ALERT_LIMIT) truncated=true;
    items.push(...found.slice(0,ALERT_LIMIT));
   } catch(error) {
    const state=error?.original?.code??error?.parent?.code;
    logger.error(JSON.stringify({level:'error',code:'NOTIFICATION_SOURCE_FAILED',source:name,sql_state:typeof state==='string'&&/^[0-9A-Z]{5}$/.test(state)?state:'UNKNOWN'}));
    failed.push(name);
   }
  }
  return {items:sortAlerts(items),failed,truncated};
 }
 return Object.freeze({
  async list(actor,query={}) {
   onlyQuery(query,[]);
   const {items,failed,truncated}=await collect(actor);
   const read=items.length?new Set((await db.query('SELECT key FROM core.notification_reads WHERE user_id=CAST(:userId AS bigint) AND key IN (:keys)',
    {replacements:{userId:actor.id,keys:items.map(item=>item.key)},type:QueryTypes.SELECT})).map(row=>row.key)):new Set();
   const marked=items.map(item=>({...item,read:read.has(item.key)}));
   return {items:marked,unread:marked.filter(item=>!item.read).length,failed,truncated};
  },
  // Okundu: yalnız kişinin o anda gördüğü bildirimler kaydedilir (bilinmeyen anahtar yok sayılır). Kişisel ekran bilgisi olduğundan denetim kaydına yazılmaz.
  async markRead(context,body) {
   const keys=markReadInput(body), current=new Set((await collect(context.actor)).items.map(item=>item.key));
   const known=keys.filter(key=>current.has(key)).sort();
   return runCommand(work=>db.transaction(work),context,{name:'notifications.mark-read',parts:{keys}},async transaction=>{
    const run=(sql,replacements)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
    if(known.length) await run(`INSERT INTO core.notification_reads (user_id,key) SELECT CAST(:userId AS bigint),k FROM jsonb_array_elements_text(CAST(:keys AS jsonb)) k
     ON CONFLICT (user_id,key) DO NOTHING RETURNING id`,{userId:context.actor.id,keys:JSON.stringify(known)});
    // Bir yıldan eski okundu bilgisi işe yaramaz.
    await run(`DELETE FROM core.notification_reads WHERE user_id=CAST(:userId AS bigint) AND read_at<now()-interval '1 year' RETURNING id`,{userId:context.actor.id});
    return {status:200,body:{read:known.length}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: notifications modülü / servis (K-134). Zamanlayıcı ve olay yoktur: sorun varken uyarı görünür, giderilince kendiliğinden kaybolur.
 * Durum değişince (termin yaklaştı → geçti) anahtar değişir, bildirim yeniden okunmamış olur. Uyarı metinleri modüllerin alerts.js dosyalarındadır.
 */
