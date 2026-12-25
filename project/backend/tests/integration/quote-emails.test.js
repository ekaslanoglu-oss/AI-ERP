import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash,randomUUID } from 'node:crypto';
import { Sequelize } from 'sequelize';
import settings from '../../config/values.cjs';
import { initModels } from '../../src/models/index.js';
import { createApp } from '../../src/app.js';
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
import { buildAuditRouter } from '../../src/modules/audit/index.js';
import { buildUsersRouter } from '../../src/modules/users/index.js';
import { buildSettingsRouter } from '../../src/modules/settings/index.js';
import { buildAccountingRouter } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
import { url,resetTestDatabase } from './test-db.js';

function iban(bban) {let remainder=0;for(const digit of bban+'292700') remainder=(remainder*10+Number(digit))%97;return 'TR'+String(98-remainder).padStart(2,'0')+bban;}

test('Quote emails: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);const servers=[];
 t.after(async()=>{for(const server of servers) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Quote-mail-password-2026!';
 await bootstrapAdmin(db,models,{email:'mail-admin@example.test',fullName:'Teklif Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='quote-mail-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 // Sahte e-posta sağlayıcısı: gerçek posta gitmez; çağrılar sayılır.
 const mail={calls:[],next:null,throws:false};
 const provider={enabled:true,sender:{email:'erp@example.test',name:'ERP'},replyTo:null,async send(args){mail.calls.push(args);if(mail.throws)throw new Error('bağlantı koptu');
  return mail.next??{status:'accepted',provider_message_id:`<q-${mail.calls.length}@test>`,error_code:null};}};
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 async function listen(mailProvider){
  const server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),usersRouter:buildUsersRouter({...deps,secret}),
   settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter({...deps,mailProvider})}).listen(0,'127.0.0.1');
  servers.push(server);await new Promise(resolve=>server.once('listening',resolve));return 'http://127.0.0.1:'+server.address().port+'/api/v1';
 }
 const base=await listen(provider),disabledBase=await listen({...provider,enabled:false});
 async function request(path,{method='GET',body,cookie,key,at=base}={}){
  const res=await fetch(at+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const cookie=(await request('/auth/login',{method:'POST',body:{email:'mail-admin@example.test',password:adminPassword}})).cookie;
 const command=(path,body,{as=cookie,key=randomUUID(),at}={})=>request(path,{method:'POST',body,cookie:as,key,at});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const ok=(r,status=200)=>{assert.equal(r.res.status,status,JSON.stringify(r.data));return r.data;};
 const fails=(r,code,status)=>assert.deepEqual([r.res.status,r.data.error],[status,code],JSON.stringify(r.data));

 // Hazırlık: firma, müşteri ve gönderilmiş teklif.
 ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Ankara',email:'satis@example.test',
  bank_accounts:[{currency:'TRY',bank_name:'Test Bank',iban:iban('0001001000000000000001')}]}));
 const customer=ok(await command('/sales/customers',{code_prefix:'ABC',party:{legal_name:'ABC Makina A.Ş.',tax_office:'Çankaya',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}],
  contacts:[{name:'Ayşe Yılmaz',email:'ayse@example.test'}]}}),201).item;
 const detail=async id=>ok(await get('/sales/quotes/'+id)).item;
 const HEAD=['currency','vat_rate','validity_days','lead_time_value','lead_time_unit','delivery_place','freight_by','payment_terms','customer_rfq_no','contact_name','contact_email','notes'];
 async function sentQuote(email='ayse@example.test'){
  let q=await detail(ok(await command('/sales/quotes',{customer_id:customer.id}),201).item.id);
  ok(await command(`/sales/quotes/${q.id}/actions/update`,{version:q.version,...Object.fromEntries(HEAD.map(k=>[k,q[k]])),currency:'TRY',contact_name:'Ayşe Yılmaz',contact_email:email,
   lines:[{part_no:'PRC-200',description:'Gövde',drawing_revision:'C',quantity:'100',price_source:'calculated',margin_percent:'20',cost_components:[{kind:'material',basis:'per_piece',quantity:'1',unit_cost:'98.76'}]}]}));
  q=await detail(q.id);ok(await command(`/sales/quotes/${q.id}/actions/send`,{version:q.version}));return detail(q.id);
 }
 const preview=async(q,language='tr')=>ok(await get(`/sales/quotes/${q.id}/email/preview?revision=${q.revision}&language=${language}`)).item;
 const history=async q=>ok(await get(`/sales/quotes/${q.id}/email/history`)).items;
 const bodyOf=p=>({revision:p.revision,language:p.language,preview_hash:p.preview_hash});
 const email=async(q,options)=>{const p=await preview(q);return command(`/sales/quotes/${q.id}/actions/email`,bodyOf(p),options);};
 const age=(id,minutes)=>db.query(`UPDATE sales.quote_email_deliveries SET created_at=created_at-CAST(:m AS int)*interval '1 minute' WHERE id=CAST(:id AS bigint)`,{replacements:{id,m:minutes}});
 let quote;

 await t.test('Gönderim: önizlemedeki PDF ve metin aynen gider; geçmiş, ek ve audit kaydı oluşur',async()=>{
  quote=await sentQuote();
  const p=await preview(quote);
  assert.deepEqual([p.recipient,p.enabled,p.active_delivery],['ayse@example.test',true,null]);
  assert.ok(!p.html_content.includes('98,76')&&!p.text_content.includes('98,76'));
  const key=randomUUID(),sent=ok(await command(`/sales/quotes/${quote.id}/actions/email`,bodyOf(p),{key}),201).item;
  assert.deepEqual([sent.status,sent.provider_message_id,sent.recipient,sent.revision,mail.calls.length],['accepted','<q-1@test>','ayse@example.test',0,1]);
  const call=mail.calls[0],pdf=Buffer.from(p.attachment_base64,'base64');
  assert.deepEqual([call.to,call.subject,call.attachment.length,call.attachment[0].name],['ayse@example.test',p.subject,1,p.attachment_name]);
  assert.ok(call.attachment[0].buffer.equals(pdf));assert.equal(createHash('sha256').update(pdf).digest('hex'),p.document_hash);
  // Aynı istek tekrar gelirse ikinci posta gitmez.
  const again=await command(`/sales/quotes/${quote.id}/actions/email`,bodyOf(p),{key});
  assert.equal(again.res.headers.get('idempotency-replayed'),'true');assert.equal(ok(again).item.id,sent.id);
  fails(await command(`/sales/quotes/${quote.id}/actions/email`,bodyOf(await preview(quote,'en')),{key}),'QUOTE_MAIL_KEY_CONFLICT',409);
  fails(await command(`/sales/quotes/${quote.id}/actions/email`,bodyOf(p)),'QUOTE_MAIL_ALREADY_REQUESTED',409);
  assert.equal(mail.calls.length,1);
  const items=await history(quote);
  assert.deepEqual(items.map(i=>[i.id,i.status,i.requested_by_name,i.attachment_name]),[[sent.id,'accepted','Teklif Yöneticisi',p.attachment_name]]);
  assert.ok(!('request_hash' in items[0])&&!('attachment_pdf' in items[0]));
  const file=ok(await get(`/sales/quotes/${quote.id}/email/history/${sent.id}/document`)).item;
  assert.ok(Object.values(file).includes(p.attachment_base64));
  const audit=await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='sales.quote_email_deliveries' ORDER BY id`);
  assert.deepEqual(audit.map(a=>[a.action,a.after.status]),[['sales.quote_email.requested','pending'],['sales.quote_email.result','accepted']]);
 });

 await t.test('Gönderilemeyen durumlar: önizlemesiz, değişmiş, taslak, eski sürüm, kapalı posta ayarı, yetkisiz',async()=>{
  const q=await sentQuote(),p=await preview(q),path=`/sales/quotes/${q.id}/actions/email`,before=mail.calls.length;
  fails(await command(path,{revision:0,language:'tr'}),'QUOTE_MAIL_PREVIEW_REQUIRED',400);
  fails(await command(path,{...bodyOf(p),preview_hash:'0'.repeat(64)}),'QUOTE_MAIL_PREVIEW_CHANGED',409);
  fails(await command(path,{...bodyOf(p),language:'de'}),'QUOTE_MAIL_LANGUAGE_INVALID',400);
  fails(await command(path,{...bodyOf(p),revision:1}),'QUOTE_MAIL_REVISION_UNAVAILABLE',409);
  fails(await command(path,bodyOf(p),{at:disabledBase}),'QUOTE_MAIL_NOT_CONFIGURED',503);
  const draft=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item;
  fails(await get(`/sales/quotes/${draft.id}/email/preview?revision=0&language=tr`),'QUOTE_MAIL_REVISION_UNAVAILABLE',409);
  // Yalnız teklif okuyabilen kullanıcı e-posta göremez ve gönderemez.
  const role=ok(await command('/users/roles',{code:'mail_reader',name:'mail_reader'}),201).item,temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!',address='mail-reader@example.test';
  ok(await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:['sales.quotes.read']}));
  ok(await command('/users/users',{email:address,full_name:'Okuyan Kişi',role_codes:['mail_reader'],temporary_password:temporary}),201);
  const login=async password=>(await request('/auth/login',{method:'POST',body:{email:address,password}})).cookie;
  ok(await request('/auth/password/change',{method:'POST',body:{current_password:temporary,new_password:personal},cookie:await login(temporary)}));
  const reader=await login(personal);
  assert.equal((await get('/sales/quotes/'+q.id,reader)).res.status,200);
  fails(await get(`/sales/quotes/${q.id}/email/history`,reader),'FORBIDDEN',403);
  fails(await command(path,bodyOf(p),{as:reader}),'FORBIDDEN',403);
  assert.deepEqual([mail.calls.length,(await history(q)).length],[before,0]);
 });

 await t.test('Başarısız gönderim: kayıt kalır, tekrar denenebilir; 5 dakikada 3 hatadan sonra durur',async()=>{
  const q=await sentQuote(),before=mail.calls.length;
  mail.next={status:'failed',provider_message_id:null,error_code:'BREVO_HTTP_400'};
  for(let i=0;i<3;i++){const item=ok(await email(q),201).item;assert.deepEqual([item.status,item.error_code],['failed','BREVO_HTTP_400']);}
  fails(await email(q),'QUOTE_MAIL_RETRY_LIMIT',429);
  assert.equal(mail.calls.length,before+3);
  for(const item of await history(q)) await age(item.id,6);
  mail.next=null;assert.equal(ok(await email(q),201).item.status,'accepted');
  assert.deepEqual((await history(q)).map(i=>i.status),['accepted','failed','failed','failed']);
 });

 await t.test('Sonucu belirsiz gönderim: yeniden gönderilmez, 15 dakika sonra elle sonuçlandırılır',async()=>{
  const q=await sentQuote();mail.throws=true;
  const item=ok(await email(q),201).item;mail.throws=false;
  assert.deepEqual([item.status,item.resolvable],['unknown',false]);
  fails(await email(q),'QUOTE_MAIL_ALREADY_REQUESTED',409);
  const path=`/sales/quotes/${q.id}/email/history/${item.id}/actions/resolve`;
  fails(await command(path,{decision:'not_sent',reason:'Panelde yok'}),'QUOTE_MAIL_RESOLUTION_UNAVAILABLE',409);
  await age(item.id,16);
  fails(await command(path,{decision:'accepted',reason:'Panelde var'}),'QUOTE_MAIL_MESSAGE_ID_REQUIRED',400);
  fails(await command(path,{decision:'belki',reason:'x'}),'QUOTE_MAIL_RESOLUTION_INVALID',400);
  // Aynı anda iki karar: yalnız biri geçerli.
  const both=await Promise.all([1,2].map(()=>command(path,{decision:'not_sent',reason:'Panelde yok'})));
  assert.deepEqual(both.map(r=>r.res.status).sort(),[200,409],JSON.stringify(both.map(r=>r.data)));
  const [resolved]=await history(q);
  assert.deepEqual([resolved.status,resolved.resolution_reason,resolved.resolved_by_name],['confirmed_not_sent','Panelde yok','Teklif Yöneticisi']);
  // Gitmediği doğrulanınca yeniden gönderilebilir.
  assert.equal(ok(await email(q),201).item.status,'accepted');
 });

 await t.test('Aynı anda iki gönderim isteğinde müşteriye tek posta gider',async()=>{
  const q=await sentQuote(),p=await preview(q),before=mail.calls.length;
  const both=await Promise.all([1,2].map(()=>command(`/sales/quotes/${q.id}/actions/email`,bodyOf(p))));
  assert.deepEqual(both.map(r=>r.res.status).sort(),[201,409],JSON.stringify(both.map(r=>r.data)));
  assert.equal(mail.calls.length,before+1);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / teklif e-postası entegrasyon testi. Gerçek PostgreSQL ve HTTP; e-posta sağlayıcısı sahtedir, posta gitmez.
 * Kapsam: gönderim ve PDF eki, geçmiş, tekrar istek, başarısızlık ve deneme sınırı, belirsiz sonucun çözülmesi, yetki, eşzamanlı gönderim.
 */
