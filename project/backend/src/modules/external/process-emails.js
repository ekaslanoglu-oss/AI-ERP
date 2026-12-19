// Tedarikçiye giden e-posta (PDF Bölüm 4 "dış proses e-posta yönetimi"; K-114): satın alma siparişi, teklif talebi ve dış proses gönderimi bilgisi
// tedarikçinin kayıtlı ilgili kişisine Brevo ile gönderilir. Gelen e-posta eşleştirme yok (Q11).
// Gönderim teklif e-postasıyla aynı üç aşamadır: (1) önizleme özeti doğrulanır, pending kaydı COMMIT edilir; (2) sağlayıcı çağrısı transaction dışında;
// (3) sonuç yazılır. Belirsiz sonuç otomatik tekrar edilmez; 15 dakika sonra elle "gitti / gitmedi" diye sonuçlandırılır.
import { QueryTypes } from 'sequelize';
import { randomUUID } from 'node:crypto';
import { HttpError } from '../../core/http-error.js';
import { iso,trimDecimal } from '../../core/format.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,requiredText,recordId,bodyId,onlyQuery } from '../../core/validation.js';
import { idempotencyKey,requestHash } from '../../core/idempotency/execute.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
import { isEmail } from '../../core/mail/index.js';
// Belge türü → okuma izni, gönderilebilir durumlar, başlık.
export const EMAIL_DOCUMENTS=Object.freeze({
 // Sipariş yalnız onaylıyken (gönderilmeden önce) veya gönderildikten sonra; taslak sipariş tedarikçiye gitmez.
 purchase_order:{permission:'purchasing.orders.read',statuses:['approved','sent'],title:()=>'Satın alma siparişi'},
 supplier_quote:{permission:'purchasing.supplier-quotes.read',statuses:['draft','requested'],title:()=>'Teklif talebi'},
 dispatch:{permission:'external.dispatches.read',statuses:['open'],title:()=>'Dış proses gönderimi'},
});
const KIND={material:'Malzeme',part:'Hazır parça',subcontract:'Fason',external_process:'Dış proses',service:'Hizmet'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const day=value=>value?String(value).slice(0,10).split('-').reverse().join('.'):'';
const qty=value=>trimDecimal(String(value))??'';
const lineName=l=>l.item?`${l.item.code} · ${l.item.name}${l.item.dimensions?' · '+l.item.dimensions:''}`:l.kind==='part'||l.kind==='service'?l.description
 :l.operation?`${l.work_order?.part_no??''} · ${l.operation.name??''}`:'';
// E-posta içeriği (fiyat yok, müşteri bilgisi yok). rows: [no, kalem, adet, teslim].
export function supplierEmailTemplate({title,number,company,supplierName,intro,facts,rows,note}) {
 const sender=company?.short_name||company?.legal_name||'';
 const subject=`${number} ${title}${sender?' — '+sender:''}`.slice(0,500);
 const factText=facts.filter(([,v])=>v).map(([k,v])=>`${k}: ${v}`);
 const textContent=[`Sayın ${supplierName},`,'',intro,'',...factText,'',...rows.map(r=>`${r[0]}. ${r[1]} — ${r[2]} adet${r[3]?' — teslim '+r[3]:''}`),
  ...(note?['',note]:[]),'','Saygılarımızla,',sender,[company?.phone,company?.email].filter(Boolean).join(' · ')].join('\n');
 const cell='border:1px solid #c9dcee;padding:4px 6px;text-align:left;font-size:13px';
 const htmlContent=`<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1e2a36">
<p>Sayın ${esc(supplierName)},</p><p>${esc(intro)}</p>
<table style="border-collapse:collapse;margin:8px 0">${facts.filter(([,v])=>v).map(([k,v])=>`<tr><td style="${cell};background:#eef5fb;font-weight:bold">${esc(k)}</td><td style="${cell}">${esc(v)}</td></tr>`).join('')}</table>
<table style="border-collapse:collapse;margin:8px 0"><tr>${['#','Kalem','Adet','Teslim'].map(h=>`<th style="${cell};background:#dcebf7">${h}</th>`).join('')}</tr>
${rows.map(r=>`<tr>${r.map(v=>`<td style="${cell}">${esc(v)}</td>`).join('')}</tr>`).join('')}</table>
${note?`<p style="white-space:pre-line">${esc(note)}</p>`:''}<p>Saygılarımızla,<br>${esc(sender)}<br>${esc([company?.phone,company?.email].filter(Boolean).join(' · '))}</p></body></html>`;
 return {subject,htmlContent,textContent};
}
const DOCUMENT_TYPES=Object.keys(EMAIL_DOCUMENTS);
const target=(values)=>{
 if(!DOCUMENT_TYPES.includes(values.document_type)) throw bad('INVALID_DOCUMENT_TYPE');
 return {documentType:values.document_type,documentId:bodyId(values.document_id,'INVALID_DOCUMENT')};
};
export function emailSendInput(body) {
 plainBody(body,['document_type','document_id','recipient','preview_hash']);
 if(typeof body.preview_hash!=='string'||!/^[a-f0-9]{64}$/.test(body.preview_hash)) throw bad('EMAIL_PREVIEW_REQUIRED');
 if(!isEmail(body.recipient)) throw bad('INVALID_EMAIL');
 return {...target(body),recipient:body.recipient,previewHash:body.preview_hash};
}
const COLUMNS=`e.id::text AS id,e.document_type,e.document_id::text AS document_id,e.document_number,e.recipient,e.subject,e.status,e.provider_message_id,e.error_code,
 e.created_at,e.finished_at,u.full_name AS requested_by_name,e.resolved_at,e.resolution_reason,ru.full_name AS resolved_by_name,
 (e.status IN ('pending','unknown') AND e.created_at<=now()-interval '15 minutes') AS resolvable`;
const FROM=`external.process_emails e JOIN system.users u ON u.id=e.requested_by LEFT JOIN system.users ru ON ru.id=e.resolved_by`;
const present=row=>({id:row.id,document_type:row.document_type,document_id:row.document_id,document_number:row.document_number,recipient:row.recipient,subject:row.subject,
 status:row.status,provider_message_id:row.provider_message_id??null,error_code:row.error_code??null,created_at:iso(row.created_at),finished_at:iso(row.finished_at),
 requested_by:row.requested_by_name??null,resolved_at:iso(row.resolved_at),resolved_by:row.resolved_by_name??null,resolution_reason:row.resolution_reason??null,resolvable:row.resolvable===true});
// documents: purchasing belge okuyucusu (order, quote); dispatches: dış proses gönderim servisi; provider: Brevo.
export function createProcessEmails(db,{documents,dispatches,companyProfile,provider,clock=Date.now,uuid=randomUUID}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,action,id,after)=>appendAudit(t,{action,entityType:'external.process_emails',entityId:id,after,actorId:context.actor.id,requestId:context.requestId});
 const allowed=(context,documentType,extra=[])=>{const permissions=context?.actor?.permissions??[];
  if(![EMAIL_DOCUMENTS[documentType].permission,...extra].every(p=>permissions.includes(p))) throw new HttpError(403,'FORBIDDEN');};
 // Tedarikçinin ilgili kişilerinin e-posta adresleri (alıcı yalnız bunlardan seçilir).
 const contacts=(supplierId,t)=>query(`SELECT c.name,c.email FROM purchasing.suppliers s JOIN accounting.party_contacts c ON c.party_id=s.party_id
  WHERE s.id=CAST(:supplierId AS bigint) AND c.email IS NOT NULL ORDER BY c.id`,{supplierId},t);
 // Belgeden e-posta içeriği (her seferinde yeniden; önizleme özeti içerik değişince değişir).
 async function content(documentType,documentId) {
  if(documentType==='dispatch') {
   const d=(await dispatches.detail(documentId)).item, {profile}=await transaction(t=>companyProfile.get(t));
   const w=d.work_order, op=d.operation;
   return {status:d.status,number:d.number,supplierId:d.supplier.id,supplierName:d.supplier.name,company:profile,
    intro:`${d.number} numaralı dış proses gönderimi bilgileri aşağıdadır.`,
    facts:[['Gönderim no',d.number],['Gönderim tarihi',day(d.sent_on)],['Beklenen dönüş',day(d.expected_return_on)],['Proses',[op.name,op.process_standard].filter(Boolean).join(' · ')],
     ['Malzeme',d.material_from==='supplier'?'Tedarikçiden':'Bizden gönderildi'],['İrsaliye no',d.waybill_no],['Sipariş',d.purchase_order?.number]],
    rows:[[1,[w.part_no,w.part_name,w.drawing_revision&&'Rev '+w.drawing_revision].filter(Boolean).join(' · '),qty(d.quantity),day(d.expected_return_on)]],
    note:[op.process_notes,d.notes].filter(Boolean).join('\n')||null};
  }
  const doc=documentType==='purchase_order'?await documents.order(documentId):await documents.quote(documentId);
  const o=doc.item, title=EMAIL_DOCUMENTS[documentType].title(o);
  return {status:o.status,number:o.number,supplierId:o.supplier.id,supplierName:doc.supplier.legal_name,company:doc.company,
   intro:documentType==='purchase_order'?`${o.number} numaralı satın alma siparişimiz aşağıdadır. Lütfen teyit ediniz.`
    :`Aşağıdaki kalemler için birim fiyat ve teslim süresi içeren teklifinizi rica ederiz.`,
   facts:[['Belge no',o.number],['Tarih',day(o.ordered_on??o.requested_on??String(o.created_at??'').slice(0,10))],['Teklif son tarihi',day(o.reply_by)],
    ['Beklenen teslim',day(o.expected_on)],['Ödeme şartı',o.payment_terms],['Teslim şartı',o.delivery_terms],['Tedarikçi teklif no',o.supplier_reference]],
   rows:o.lines.map(l=>[l.line_no,`${KIND[l.kind]??''}: ${lineName(l)}`,qty(l.quantity),day(l.expected_on??o.expected_on)]),note:o.notes??null};
 }
 async function build(documentType,documentId,recipient) {
  const data=await content(documentType,documentId);
  if(!EMAIL_DOCUMENTS[documentType].statuses.includes(data.status)) throw new HttpError(409,'EMAIL_DOCUMENT_STATUS_INVALID');
  const template=supplierEmailTemplate({title:EMAIL_DOCUMENTS[documentType].title({status:data.status}),...data});
  const hash=requestHash({documentType,documentId,recipient,sender:provider.sender,replyTo:provider.replyTo,...template});
  return {data,template,hash};
 }
 return Object.freeze({
  // Belgenin gönderim geçmişi.
  async list(context,rawQuery) {
   onlyQuery(rawQuery,['document_type','document_id']);
   const input=target(rawQuery); allowed(context,input.documentType);
   const items=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} WHERE e.document_type=:documentType AND e.document_id=CAST(:documentId AS bigint) ORDER BY e.id DESC LIMIT 200`,input,t));
   return {enabled:provider.enabled,items:items.map(present)};
  },
  // Önizleme: alıcı seçenekleri (tedarikçinin ilgili kişileri), konu, içerik ve özet. recipient verilmezse ilk kişi.
  async preview(context,rawQuery) {
   onlyQuery(rawQuery,['document_type','document_id','recipient']);
   const input=target(rawQuery); allowed(context,input.documentType);
   const first=await content(input.documentType,input.documentId);
   const options=await transaction(t=>contacts(first.supplierId,t));
   const recipient=rawQuery.recipient??options[0]?.email??null;
   if(!recipient) return {item:{enabled:provider.enabled,recipients:[],recipient:null}};
   if(!options.some(o=>o.email.toLowerCase()===String(recipient).toLowerCase())) throw new HttpError(422,'EMAIL_RECIPIENT_NOT_CONTACT');
   const {template,hash}=await build(input.documentType,input.documentId,recipient);
   return {item:{enabled:provider.enabled,recipients:options,recipient,sender:provider.sender,reply_to:provider.replyTo,subject:template.subject,
    html_content:template.htmlContent,text_content:template.textContent,preview_hash:hash}};
  },
  async send(context,body) {
   const input=emailSendInput(body), key=idempotencyKey(context.idempotencyKey);
   allowed(context,input.documentType);
   // Tekrar istek: aynı kullanıcı + anahtar → kayıtlı sonuç (belge o arada değişmiş olsa da).
   const replay=async t=>{
    const [existing]=await query(`SELECT ${COLUMNS},e.request_hash FROM ${FROM} WHERE e.requested_by=CAST(:actorId AS bigint) AND e.idempotency_key=:key`,{actorId:context.actor.id,key},t);
    if(existing && existing.request_hash!==input.previewHash) throw new HttpError(409,'EMAIL_KEY_CONFLICT');
    return existing?{replayed:true,item:present(existing)}:null;
   };
   const earlier=await transaction(replay);
   if(earlier) return {status:200,replayed:true,body:{item:earlier.item}};
   const {data,template,hash}=await build(input.documentType,input.documentId,input.recipient);
   // Aşama 1: kayıt (bekleyen gönderim varken ikincisi yok).
   const reservation=await transaction(async t=>{
    // Belge başına danışma kilidi (anahtar tek parametre: SQL metninde ':' Sequelize yer tutucusuyla karışmasın).
    await write(`SELECT pg_advisory_xact_lock(hashtext(:lockKey))`,{lockKey:`external.process_emails/${input.documentType}/${input.documentId}`},t);
    const existing=await replay(t);
    if(existing) return existing;
    if(!provider.enabled) throw new HttpError(503,'MAIL_NOT_CONFIGURED');
    if(hash!==input.previewHash) throw new HttpError(409,'EMAIL_PREVIEW_CHANGED');
    if(!(await contacts(data.supplierId,t)).some(o=>o.email.toLowerCase()===input.recipient.toLowerCase())) throw new HttpError(422,'EMAIL_RECIPIENT_NOT_CONTACT');
    const [pending]=await query(`SELECT 1 FROM external.process_emails WHERE document_type=:documentType AND document_id=CAST(:documentId AS bigint) AND lower(recipient)=lower(:recipient)
     AND status IN ('pending','unknown') LIMIT 1`,input,t);
    if(pending) throw new HttpError(409,'EMAIL_ALREADY_PENDING');
    const [failures]=await query(`SELECT count(*)::int AS n FROM external.process_emails WHERE document_type=:documentType AND document_id=CAST(:documentId AS bigint)
     AND lower(recipient)=lower(:recipient) AND status='failed' AND created_at>now()-interval '5 minutes'`,input,t);
    if(failures.n>=3) throw new HttpError(429,'EMAIL_RETRY_LIMIT');
    const providerKey=uuid();
    const [row]=await write(`INSERT INTO external.process_emails(document_type,document_id,document_number,supplier_id,recipient,subject,text_content,requested_by,idempotency_key,request_hash,provider_key)
     VALUES(:documentType,CAST(:documentId AS bigint),:number,CAST(:supplierId AS bigint),:recipient,:subject,:text,CAST(:actorId AS bigint),:key,:hash,CAST(:providerKey AS uuid)) RETURNING id::text AS id`,
     {...input,number:data.number,supplierId:data.supplierId,subject:template.subject,text:template.textContent,actorId:context.actor.id,key,hash,providerKey},t);
    await audit(t,context,'external.process-email.requested',row.id,{document_type:input.documentType,document_number:data.number,recipient:input.recipient,provider_key:providerKey,status:'pending'});
    return {id:row.id,providerKey,reservedAt:clock()};
   });
   if(reservation.replayed) return {status:200,replayed:true,body:{item:reservation.item}};
   // Aşama 2: ağ isteği transaction dışında; belirsizlikte tekrar yok.
   let result={status:'unknown',provider_message_id:null,error_code:'MAIL_OUTCOME_UNKNOWN'};
   try{if(clock()-reservation.reservedAt<60000) result=await provider.send({to:input.recipient,...template,providerKey:reservation.providerKey});}catch{/* sonuç kesin değil */}
   // Aşama 3: sonuç ve audit aynı transaction'da.
   try{return await transaction(async t=>{
    const [changed]=await write(`UPDATE external.process_emails SET status=:status,provider_message_id=:provider_message_id,error_code=:error_code,finished_at=now()
     WHERE id=CAST(:id AS bigint) AND status='pending' RETURNING id`,{id:reservation.id,...result},t);
    if(changed) await audit(t,context,'external.process-email.result',reservation.id,{status:result.status,error_code:result.error_code,provider_message_id:result.provider_message_id});
    const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE e.id=CAST(:id AS bigint)`,{id:reservation.id},t);
    return {status:200,body:{item:present(row)}};
   });}catch{throw new HttpError(503,'EMAIL_OUTCOME_UNKNOWN');}
  },
  // Belirsiz / bekleyen gönderimi 15 dakika sonra elle sonuçlandırma: gitti (sağlayıcı mesaj no ile) veya gitmedi.
  async resolve(context,id,body) {
   const targetId=recordId(id);
   plainBody(body,['decision','reason','provider_message_id']);
   if(!['accepted','not_sent'].includes(body.decision)) throw bad('EMAIL_RESOLUTION_INVALID');
   const reason=requiredText(body.reason,1000,'INVALID_REASON');
   const providerMessageId=body.decision==='accepted'?requiredText(body.provider_message_id,512,'EMAIL_MESSAGE_ID_REQUIRED'):null;
   if(body.decision==='not_sent'&&body.provider_message_id!=null&&body.provider_message_id!=='') throw bad('EMAIL_RESOLUTION_INVALID');
   const status=body.decision==='accepted'?'confirmed_accepted':'confirmed_not_sent';
   return runCommand(transaction,context,{name:'external.process-emails.resolve',parts:{id:targetId,status,reason,providerMessageId}},async t=>{
    const [old]=await write(`SELECT ${COLUMNS} FROM ${FROM} WHERE e.id=CAST(:id AS bigint) FOR UPDATE OF e`,{id:targetId},t);
    found(old); allowed(context,old.document_type);
    if(old.resolvable!==true) throw new HttpError(409,'EMAIL_RESOLUTION_UNAVAILABLE');
    await write(`UPDATE external.process_emails SET status=:status,provider_message_id=:providerMessageId,error_code=NULL,finished_at=COALESCE(finished_at,now()),
     resolved_by=CAST(:actorId AS bigint),resolved_at=now(),resolution_reason=:reason WHERE id=CAST(:id AS bigint) RETURNING id`,
     {status,providerMessageId,reason,actorId:context.actor.id,id:targetId},t);
    await audit(t,context,'external.process-email.resolved',targetId,{previous_status:old.status,status,reason,provider_message_id:providerMessageId});
    return {status:200,body:{id:targetId,status}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / tedarikçiye giden e-posta (K-114; tablo external.process_emails). Satın alma siparişi, teklif talebi ve dış proses gönderimi
 * tedarikçinin kayıtlı ilgili kişisine (alıcı yalnız tedarikçi kartındaki e-postalardan) fiyatsız ve müşteri bilgisi olmadan gönderilir; PDF eki yok.
 * Gelen e-posta eşleştirme (unmatched-emails) Q11 netleşince.
 */
