import { createHash,randomUUID } from 'node:crypto';
import { HttpError } from '../../core/http-error.js';
import { found,runCommand } from '../../core/command.js';
import { recordId,plainBody,versionValue,requiredText } from '../../core/validation.js';
import { idempotencyKey,requestHash } from '../../core/idempotency/execute.js';
import { quoteMailDocument,quoteEmailTemplate } from './quote-mail-template.js';
import { buildQuoteMailPdf } from './quote-mail-pdf.js';

const sha=value=>createHash('sha256').update(value).digest('hex');
const language=value=>{if(!['tr','en'].includes(value))throw new HttpError(400,'QUOTE_MAIL_LANGUAGE_INVALID');return value;};
const previewInput=body=>{plainBody(body,['revision','language']);return {revision:versionValue(body.revision,'INVALID_REVISION'),language:language(body.language)};};
const sendInput=body=>{plainBody(body,['revision','language','preview_hash']);if(typeof body.preview_hash!=='string'||!/^[a-f0-9]{64}$/.test(body.preview_hash))throw new HttpError(400,'QUOTE_MAIL_PREVIEW_REQUIRED');return {...previewInput({revision:body.revision,language:body.language}),preview_hash:body.preview_hash};};
const publicRow=row=>{const {request_hash,...rest}=row;return rest;};
const allowed=(context,resolve=false)=>{const permissions=context?.actor?.permissions;if(!Array.isArray(permissions)||!['sales.quotes.read','sales.quotes.send','sales.quotes.email',...(resolve?['sales.quotes.email.resolve']:[])].every(p=>permissions.includes(p)))throw new HttpError(403,'FORBIDDEN');};

export function createQuoteMailService(repository,{quotes,provider,logoUrl=null,clock=Date.now,uuid=randomUUID}){
 const audit=(context,transaction,action,deliveryId,after)=>repository.audit({actorId:context.actor.id,requestId:context.requestId,action,entityType:'sales.quote_email_deliveries',entityId:deliveryId,after},transaction);
 async function current(quoteId,input,transaction,lock=false){
  const quote=found(await quotes.getQuote(quoteId,transaction,{lock}));
  if(quote.status!=='sent'||quote.expired||quote.revision!==input.revision)throw new HttpError(409,'QUOTE_MAIL_REVISION_UNAVAILABLE');
  if(!quote.customer_active)throw new HttpError(422,'CUSTOMER_INACTIVE');
  const revision=found(await repository.revision(quoteId,input.revision,transaction));
  const document=quoteMailDocument(revision.snapshot,input.language), template=quoteEmailTemplate(document,{logoUrl});
  const pdf=buildQuoteMailPdf(document), documentHash=sha(pdf);
  const hash=requestHash({quoteId,revisionId:revision.id,revision:input.revision,language:input.language,recipient:document.recipient,
   sender:provider.sender,replyTo:provider.replyTo,subject:template.subject,html:template.htmlContent,text:template.textContent,filename:document.filename,documentHash});
  return {revision,document,template,pdf,documentHash,hash};
 }
 return {
  async preview(context,id,query){allowed(context);const quoteId=recordId(id);plainBody(query,['revision','language']);
   if(typeof query.revision!=='string'||!/^\d{1,10}$/.test(query.revision))throw new HttpError(400,'INVALID_REVISION');
   const input=previewInput({revision:Number(query.revision),language:query.language});
   return repository.transaction(async t=>{const data=await current(quoteId,input,t);const active=await repository.active(data.revision.id,data.document.recipient,t);return {item:{revision:input.revision,language:input.language,recipient:data.document.recipient,
    sender:provider.sender,reply_to:provider.replyTo,enabled:provider.enabled,subject:data.template.subject,html_content:data.template.htmlContent,text_content:data.template.textContent,preview_hash:data.hash,document_hash:data.documentHash,
    attachment_name:data.document.filename,attachment_base64:data.pdf.toString('base64'),active_delivery:active?publicRow(active):null}};});
  },
  async history(context,id){allowed(context);const quoteId=recordId(id);return repository.transaction(async t=>{found(await quotes.getQuote(quoteId,t));return {enabled:provider.enabled,items:(await repository.history(quoteId,t)).map(publicRow)};});},
  async attachment(context,id,deliveryId){allowed(context);const quoteId=recordId(id),target=recordId(deliveryId);return repository.transaction(async t=>{found(await quotes.getQuote(quoteId,t));const file=found(await repository.attachment(quoteId,target,t));if(!Buffer.isBuffer(file.attachment_pdf)||sha(file.attachment_pdf)!==file.document_hash)throw new HttpError(409,'QUOTE_MAIL_ATTACHMENT_INTEGRITY');return {item:{attachment_name:file.attachment_name,attachment_base64:file.attachment_pdf.toString('base64'),document_hash:file.document_hash}};});},
  async send(context,id,body){
   allowed(context);const quoteId=recordId(id),input=sendInput(body),key=idempotencyKey(context.idempotencyKey);
   // Aşama 1: kilit altında dondurulmuş veriyi ve önizleme özetini doğrula; pending kaydını COMMIT et.
   // Aynı anahtar / aynı alıcı ve revizyon için ikinci bir sağlayıcı çağrısı yapılmaz.
   const reservation=await repository.transaction(async t=>{
    found(await quotes.getQuote(quoteId,t,{lock:true}));
    const existing=await repository.byKey(quoteId,input.revision,context.actor.id,key,t);
    if(existing){if(existing.request_hash!==input.preview_hash||existing.language!==input.language)throw new HttpError(409,'QUOTE_MAIL_KEY_CONFLICT');return {replayed:true,item:publicRow(existing)};}
    if(!provider.enabled)throw new HttpError(503,'QUOTE_MAIL_NOT_CONFIGURED');
    const data=await current(quoteId,input,t);
    if(data.hash!==input.preview_hash)throw new HttpError(409,'QUOTE_MAIL_PREVIEW_CHANGED');
    if(await repository.active(data.revision.id,data.document.recipient,t))throw new HttpError(409,'QUOTE_MAIL_ALREADY_REQUESTED');
    if(await repository.countRecentFailures(data.revision.id,data.document.recipient,t)>=3)throw new HttpError(429,'QUOTE_MAIL_RETRY_LIMIT');
    const providerKey=uuid();const deliveryId=await repository.insert({revisionId:data.revision.id,actorId:context.actor.id,recipient:data.document.recipient,language:input.language,
     subject:data.template.subject,key,hash:data.hash,documentHash:data.documentHash,filename:data.document.filename,pdf:data.pdf,providerKey},t);
    await audit(context,t,'sales.quote_email.requested',deliveryId,{quote_id:quoteId,revision:input.revision,recipient:data.document.recipient,language:input.language,provider_key:providerKey,document_sha256:data.documentHash,status:'pending'});
    return {deliveryId,providerKey,data,reservedAt:clock()};
   });
   if(reservation.replayed)return {item:reservation.item,replayed:true};
   const {deliveryId,providerKey,data,reservedAt}=reservation;
   // Aşama 2: ağ isteği transaction dışında. Gecikmiş/suspend olmuş bir isteği göndermemeye çalış; belirsizlikte tekrar yok.
   let result={status:'unknown',provider_message_id:null,error_code:'MAIL_OUTCOME_UNKNOWN'};
   try{if(clock()-reservedAt<60000)result=await provider.send({to:data.document.recipient,...data.template,attachment:[{name:data.document.filename,buffer:data.pdf}],providerKey});}catch{/* sonucu kesin değil */}
   // Aşama 3: sonucu ve audit kaydını aynı transaction'da yaz. Yazma başarısızsa pending korunur.
   try{return await repository.transaction(async t=>{
    const changed=await repository.finish(deliveryId,result,t);
    if(changed)await audit(context,t,'sales.quote_email.result',deliveryId,{status:result.status,error_code:result.error_code,provider_message_id:result.provider_message_id});
    return {item:publicRow(found(await repository.delivery(quoteId,deliveryId,t))),replayed:false};
   });}catch{throw new HttpError(503,'QUOTE_MAIL_OUTCOME_UNKNOWN');}
  },
  async resolve(context,id,deliveryId,body){
   allowed(context,true);const quoteId=recordId(id),target=recordId(deliveryId);plainBody(body,['decision','reason','provider_message_id']);
   if(!['accepted','not_sent'].includes(body.decision))throw new HttpError(400,'QUOTE_MAIL_RESOLUTION_INVALID');
   const reason=requiredText(body.reason,1000,'QUOTE_MAIL_RESOLUTION_REASON');
   const providerMessageId=body.decision==='accepted'?requiredText(body.provider_message_id,512,'QUOTE_MAIL_MESSAGE_ID_REQUIRED'):null;
   if(body.decision==='not_sent'&&body.provider_message_id!=null&&body.provider_message_id!=='')throw new HttpError(400,'QUOTE_MAIL_RESOLUTION_INVALID');
   const status=body.decision==='accepted'?'confirmed_accepted':'confirmed_not_sent';
   return runCommand(repository.transaction,context,{name:'sales.quote_email.resolve',parts:{quoteId,target,status,reason,providerMessageId}},async t=>{
    found(await quotes.getQuote(quoteId,t,{lock:true}));const old=found(await repository.delivery(quoteId,target,t,{lock:true}));
    if(!old.resolvable)throw new HttpError(409,'QUOTE_MAIL_RESOLUTION_UNAVAILABLE');
    if(!await repository.resolve(target,{status,providerMessageId,reason,actorId:context.actor.id},t))throw new HttpError(409,'QUOTE_MAIL_RESOLUTION_UNAVAILABLE');
    await audit(context,t,'sales.quote_email.resolved',target,{previous_status:old.status,status,reason,provider_message_id:providerMessageId});
    return {status:200,body:{item:publicRow(found(await repository.delivery(quoteId,target,t)))}};
   });
  }
 };
}
