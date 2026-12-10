import { QueryTypes } from 'sequelize';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
// PDF ve iç hash değerleri liste yanıtına dahil edilmez. Süre dolan pending kaydı silinmez veya yeniden gönderilmez.
const publicColumns=`d.id::text AS id,r.revision,d.recipient,d.language,d.subject,d.status,d.provider_message_id,d.error_code,
 d.provider_key::text AS provider_key,d.document_hash,d.attachment_name,d.created_at,d.finished_at,d.requested_by::text AS requested_by,u.full_name AS requested_by_name,
 d.resolved_at,d.resolution_reason,ru.full_name AS resolved_by_name,
 (d.status IN ('pending','unknown') AND d.created_at<=now()-interval '15 minutes') AS resolvable`;
const from=`sales.quote_email_deliveries d JOIN sales.quote_revisions r ON r.id=d.quote_revision_id JOIN system.users u ON u.id=d.requested_by LEFT JOIN system.users ru ON ru.id=d.resolved_by`;
export function createQuoteMailRepository(db){
 const query=(sql,replacements,transaction)=>{requireTransaction(transaction);return db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});};
 return {
  transaction:work=>db.transaction(work),
  async revision(quoteId,revision,transaction){return (await query(`SELECT id::text AS id,revision,snapshot FROM sales.quote_revisions WHERE quote_id=CAST(:quoteId AS bigint) AND revision=:revision`,{quoteId,revision},transaction))[0]??null;},
  async byKey(quoteId,revision,actorId,key,transaction){return (await query(`SELECT ${publicColumns},d.request_hash FROM ${from} WHERE r.quote_id=CAST(:quoteId AS bigint) AND r.revision=:revision AND d.requested_by=CAST(:actorId AS bigint) AND d.idempotency_key=:key`,{quoteId,revision,actorId,key},transaction))[0]??null;},
  async active(revisionId,recipient,transaction){return (await query(`SELECT ${publicColumns} FROM ${from} WHERE r.id=CAST(:revisionId AS bigint) AND lower(d.recipient)=lower(:recipient) AND d.status IN ('pending','unknown','accepted','confirmed_accepted')`,{revisionId,recipient},transaction))[0]??null;},
  async unresolved(quoteId,revision,transaction){return (await query(`SELECT d.id FROM sales.quote_email_deliveries d JOIN sales.quote_revisions r ON r.id=d.quote_revision_id WHERE r.quote_id=CAST(:quoteId AS bigint) AND r.revision=:revision AND d.status IN ('pending','unknown') LIMIT 1`,{quoteId,revision},transaction)).length>0;},
  async countRecentFailures(revisionId,recipient,transaction){return (await query(`SELECT count(*)::int AS n FROM sales.quote_email_deliveries WHERE quote_revision_id=CAST(:revisionId AS bigint) AND lower(recipient)=lower(:recipient) AND status='failed' AND created_at>now()-interval '5 minutes'`,{revisionId,recipient},transaction))[0].n;},
  async insert(values,transaction){requireTransaction(transaction);const rows=await db.query(`INSERT INTO sales.quote_email_deliveries(quote_revision_id,requested_by,recipient,language,subject,idempotency_key,request_hash,document_hash,attachment_name,attachment_pdf,provider_key)
    VALUES(CAST($revisionId AS bigint),CAST($actorId AS bigint),$recipient,$language,$subject,$key,$hash,$documentHash,$filename,$pdf,CAST($providerKey AS uuid)) RETURNING id::text AS id`,{bind:values,type:QueryTypes.SELECT,transaction});return rows[0].id;},
  async delivery(quoteId,deliveryId,transaction,{lock=false}={}){return (await query(`SELECT ${publicColumns} FROM ${from} WHERE r.quote_id=CAST(:quoteId AS bigint) AND d.id=CAST(:deliveryId AS bigint)${lock?' FOR UPDATE OF d':''}`,{quoteId,deliveryId},transaction))[0]??null;},
  async finish(deliveryId,result,transaction){return (await query(`UPDATE sales.quote_email_deliveries SET status=:status,provider_message_id=:provider_message_id,error_code=:error_code,finished_at=now() WHERE id=CAST(:deliveryId AS bigint) AND status='pending' RETURNING id::text AS id`,{deliveryId,...result},transaction))[0]??null;},
  async history(quoteId,transaction){return query(`SELECT ${publicColumns} FROM ${from} WHERE r.quote_id=CAST(:quoteId AS bigint) ORDER BY d.id DESC LIMIT 200`,{quoteId},transaction);},
  async attachment(quoteId,deliveryId,transaction){return (await query(`SELECT d.attachment_name,d.attachment_pdf,d.document_hash FROM sales.quote_email_deliveries d JOIN sales.quote_revisions r ON r.id=d.quote_revision_id WHERE r.quote_id=CAST(:quoteId AS bigint) AND d.id=CAST(:deliveryId AS bigint)`,{quoteId,deliveryId},transaction))[0]??null;},
  async resolve(deliveryId,{status,providerMessageId,reason,actorId},transaction){return (await query(`UPDATE sales.quote_email_deliveries SET status=:status,provider_message_id=:providerMessageId,error_code=NULL,finished_at=COALESCE(finished_at,now()),resolved_by=CAST(:actorId AS bigint),resolved_at=now(),resolution_reason=:reason WHERE id=CAST(:deliveryId AS bigint) AND status IN ('unknown','pending') AND created_at<=now()-interval '15 minutes' RETURNING id::text AS id`,{deliveryId,status,providerMessageId,reason,actorId},transaction))[0]??null;},
  audit:(entry,transaction)=>appendAudit(transaction,entry),
 };
}
