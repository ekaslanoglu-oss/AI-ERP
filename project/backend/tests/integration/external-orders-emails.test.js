// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
import { buildProductionRouter } from '../../src/modules/production/index.js';
import { buildQualityRouter } from '../../src/modules/quality/index.js';
import { buildPurchasingRouter } from '../../src/modules/purchasing/index.js';
import { buildExternalRouter } from '../../src/modules/external/index.js';
import { buildStockRouter } from '../../src/modules/stock/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Dış proses siparişleri (SAS görünümü, fiyatsız), /external/process-types yönlendirmesi ve tedarikçiye giden e-posta (K-114).
test('External orders, process types and supplier emails: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Emails-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'emails-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='emails-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 // Sahte Brevo: çağrıları kaydeder; mail.next verilirse o sonucu döner.
 const mail={calls:[],next:null};
 const mailProvider={enabled:true,sender:{email:'erp@example.test',name:'ERP'},replyTo:null,
  async send(args){mail.calls.push(args);return mail.next??{status:'accepted',provider_message_id:`<msg-${mail.calls.length}@brevo>`,error_code:null};}};
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter({...deps,mailProvider}),stockRouter:buildStockRouter({...deps,secret})}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('emails-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const ok=(result,status=200)=>{assert.equal(result.res.status,status,JSON.stringify(result.data));return result.data;};
 const fails=(result,error,status)=>{assert.equal(result.data.error,error,JSON.stringify(result.data));if(status) assert.equal(result.res.status,status);};
 async function userWith(code,permissions) {
  const role=(await command('/users/roles',{code,name:code})).data.item;
  ok(await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:permissions}));
  const temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!',email=code+'@example.test';
  const user=ok(await command('/users/users',{email,full_name:code,role_codes:[code],temporary_password:temporary}),201).item;
  const first=await login(email,temporary);
  ok(await request('/auth/password/change',{method:'POST',body:{current_password:temporary,new_password:personal},cookie:first}));
  return {id:user.id,cookie:await login(email,personal)};
 }
 const operation=async id=>(await get('/production/shop-floor/operations/'+id)).data.item;
 let coating, plating, qualityStaff, customer, inspector;
 const types=async()=>(await get('/settings/operation-types')).data.items;
 // İş emri: tek kalemli teklif → sipariş → onay; verilen işlem sırasıyla plan ve üretime açma.
 async function workOrder(partNo,description,operations) {
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:partNo,description,drawing_revision:'A',quantity:'100',unit_price:'7'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  let order=(await get('/sales/orders/'+ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-'+partNo}),201).item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-'+partNo,order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'100',due_date:null,lot_no:'LOT-'+partNo,
    material_grade:'AL 7075',material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const base={machine_group_id:null,machine_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false,process_standard:null,process_type_id:null,operation_type_id:null,characteristics:[]};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:operations.map(op=>({...base,...op}))}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  return {wo,ops:(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations};
 }
 const orderOf=async id=>(await get('/purchasing/orders/'+id)).data.item;
 async function sendOrder(id) {let o=await orderOf(id);ok(await command(`/purchasing/orders/${id}/actions/approve`,{version:o.version}));o=await orderOf(id);
  ok(await command(`/purchasing/orders/${id}/actions/send`,{version:o.version,ordered_on:'2026-12-01'}));return orderOf(id);}
 const receiver=()=>({received_by_staff_id:qualityStaff.id,pin:'593718'});

 let coat, plainSupplier, poExternal, poService, quote, dispatch, reader;

 await t.test('Migration: table, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['external.emails.read','external.emails.send']) assert.ok(me.permissions.includes(code),code);
  assert.equal((await rows(`SELECT to_regclass('external.process_emails')::text AS t`))[0].t,'external.process_emails');
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('external.process_emails'));
  // Gelen e-posta eşleştirme hâlâ planlı (Q11).
  fails(await get('/external/unmatched-emails'),'NOT_IMPLEMENTED',501);
 });

 await t.test('Setup: company, suppliers with contacts, work order with an external process step',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',phone:'0312 000 00 00',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  coating=(await get('/settings/process-types')).data.items.find(x=>x.name==='Kaplama');
  plating=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplamacı Metal A.Ş.',contacts:[{name:'Satış',email:'satis@kaplama.test'},{name:'Kalite',email:'kalite@kaplama.test'},{name:'Telefon',phone:'0312'}]},
   process_type_ids:[coating.id]}),201).item;
  plating=ok(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved',valid_until:null})).item;
  plainSupplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kişisiz Ltd.'}}),201).item;
  plainSupplier=ok(await command(`/purchasing/suppliers/${plainSupplier.id}/actions/set-approval`,{version:plainSupplier.version,status:'approved',valid_until:null})).item;
  customer=ok(await command('/sales/customers',{code_prefix:'GZL',party:{legal_name:'Gizli Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const final=(await types()).find(x=>x.name==='Son kontrol');
  const made=await workOrder('PRT-700','Gövde',[{execution:'external_process',process_type_id:coating.id,process_standard:'MIL-A-8625 Tip II'},
   {execution:'in_house',operation_type_id:final.id,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}]);
  coat={...made.ops[0],wo:made.wo};
 });

 await t.test('External orders: only subcontract / external process / part lines, no prices, dispatched and remaining quantities',async()=>{
  poExternal=await sendOrder(ok(await command('/purchasing/orders',{supplier_id:plating.id,currency:'TRY',expected_on:'2027-01-20',
   lines:[{kind:'external_process',operation_id:coat.id,quantity:'100',unit_price:'2.5'},{kind:'service',description:'Kaplama sertifikası',quantity:'1',unit_price:'10'}]}),201).id);
  poService=ok(await command('/purchasing/orders',{supplier_id:plating.id,currency:'TRY',lines:[{kind:'service',description:'Kalibrasyon',quantity:'1'}]}),201);
  dispatch=ok(await command('/external/dispatches',{operation_id:coat.id,supplier_id:plating.id,quantity:'40',sent_on:'2026-12-10',expected_return_on:'2026-12-20',
   purchase_order_line_id:poExternal.lines[0].id}),201).item;
  const list=ok(await get('/external/orders'));
  assert.deepEqual(list.items.map(o=>o.number),[poExternal.number]);
  const [o]=list.items;
  assert.deepEqual(o.lines.map(l=>[l.kind,l.quantity,l.dispatched_quantity,l.received_quantity,l.remaining,l.work_order.number]),[['external_process','100','40','0','100',coat.wo.number]]);
  for(const key of ['total','currency','unpriced_line_count']) assert.ok(!(key in o),key);
  assert.ok(!('unit_price' in o.lines[0]) && !('line_total' in o.lines[0]));
  const detail=ok(await get('/external/orders/'+poExternal.id)).item;
  assert.deepEqual(detail.dispatches.map(d=>[d.number,d.quantity,d.status,d.line_no]),[[dispatch.number,'40','open',1]]);
  fails(await get('/external/orders/'+poService.id),'NOT_FOUND',404);
  assert.deepEqual(ok(await get('/external/orders?work_order_id='+coat.wo.id)).items.length,1);
  assert.deepEqual(ok(await get('/external/orders?status=received')).items,[]);
  fails(await get('/external/orders?status=x'),'INVALID_FILTER',400);
  fails(await get('/external/orders?price=1'),'INVALID_FILTER',400);
  // Okuma izni dış proses gönderimi okuma iznidir; satın alma izni gerekmez.
  reader=await userWith('ext_reader',['external.dispatches.read']);
  assert.equal(ok(await get('/external/orders',reader.cookie)).items.length,1);
  fails(await get('/external/orders',(await userWith('ext_none',['purchasing.orders.read'])).cookie),'FORBIDDEN',403);
 });

 await t.test('External process types: same resource and permissions as settings',async()=>{
  assert.deepEqual(ok(await get('/external/process-types')),ok(await get('/settings/process-types')));
  fails(await get('/external/process-types',reader.cookie),'FORBIDDEN',403);
  const key=randomUUID(), body={name:'Pasivasyon',default_stage:'post'};
  const first=await command('/external/process-types',body,{key});
  // Şema settings'in: bilinmeyen alan aynı hata.
  fails(await command('/external/process-types',{...body,category:'x'}),'UNKNOWN_FIELD',400);
  const created=ok(first,201);
  assert.deepEqual(ok(await command('/external/process-types',body,{key}),201),created);
  assert.ok((await get('/settings/process-types')).data.items.some(x=>x.name==='Pasivasyon'));
  fails(await command('/settings/process-types',{name:'pasivasyon',default_stage:'post'}),'DUPLICATE_NAME');
 });

 await t.test('Supplier email: purchase order preview, send, replay, recipient and status checks',async()=>{
  const q=`document_type=purchase_order&document_id=${poExternal.id}`;
  const preview=ok(await get('/external/emails/preview?'+q)).item;
  assert.deepEqual(preview.recipients.map(r=>r.email),['satis@kaplama.test','kalite@kaplama.test']);
  assert.equal(preview.recipient,'satis@kaplama.test');
  assert.equal(preview.subject,`${poExternal.number} Satın alma siparişi — ÖRNEK`);
  assert.ok(preview.text_content.includes('Dış proses: PRT-700'));
  for(const secret of ['2.5','2,5','250','Gizli Savunma','GZL']) assert.ok(!preview.text_content.includes(secret)&&!preview.html_content.includes(secret),secret);
  assert.match(preview.preview_hash,/^[a-f0-9]{64}$/);
  const kalite=ok(await get('/external/emails/preview?'+q+'&recipient=kalite@kaplama.test')).item;
  assert.notEqual(kalite.preview_hash,preview.preview_hash);
  fails(await get('/external/emails/preview?'+q+'&recipient=baska@firma.test'),'EMAIL_RECIPIENT_NOT_CONTACT',422);
  fails(await get('/external/emails/preview?document_type=invoice&document_id=1'),'INVALID_DOCUMENT_TYPE',400);
  // Taslak sipariş tedarikçiye e-postayla gitmez.
  fails(await get(`/external/emails/preview?document_type=purchase_order&document_id=${poService.id}`),'EMAIL_DOCUMENT_STATUS_INVALID',409);
  // Kişisi olmayan tedarikçi: alıcı yok.
  const lonely=ok(await command('/purchasing/orders',{supplier_id:plainSupplier.id,currency:'TRY',lines:[{kind:'service',description:'Ölçüm',quantity:'1'}]}),201);
  let lo=await orderOf(lonely.id);ok(await command(`/purchasing/orders/${lonely.id}/actions/approve`,{version:lo.version}));
  assert.deepEqual(ok(await get(`/external/emails/preview?document_type=purchase_order&document_id=${lonely.id}`)).item.recipients,[]);
  const body={document_type:'purchase_order',document_id:poExternal.id,recipient:'satis@kaplama.test',preview_hash:preview.preview_hash};
  fails(await command('/external/emails',{...body,recipient:'baska@firma.test'}),'EMAIL_PREVIEW_CHANGED',409);
  fails(await command('/external/emails',{...body,preview_hash:undefined}),'EMAIL_PREVIEW_REQUIRED',400);
  // Gönderim ve tekrar istek: sağlayıcı bir kez çağrılır.
  const key=randomUUID();
  const sent=ok(await command('/external/emails',body,{key}));
  assert.deepEqual([sent.item.status,sent.item.provider_message_id,sent.item.document_number,sent.item.recipient],['accepted','<msg-1@brevo>',poExternal.number,'satis@kaplama.test']);
  const again=await command('/external/emails',body,{key});
  assert.equal(again.res.headers.get('idempotency-replayed'),'true');
  assert.deepEqual(ok(again).item,sent.item);
  fails(await command('/external/emails',{...body,preview_hash:kalite.preview_hash,recipient:'kalite@kaplama.test'},{key}),'EMAIL_KEY_CONFLICT',409);
  assert.equal(mail.calls.length,1);
  assert.deepEqual([mail.calls[0].to,mail.calls[0].subject,mail.calls[0].attachment],['satis@kaplama.test',preview.subject,undefined]);
  // Yetki: belgeyi okuyamayan e-posta gönderemez; okuma izni geçmişi gösterir.
  const sender=await userWith('ext_sender',['external.emails.send','external.emails.read']);
  fails(await get('/external/emails/preview?'+q,sender.cookie),'FORBIDDEN',403);
  fails(await command('/external/emails',body,{as:sender.cookie}),'FORBIDDEN',403);
  fails(await get('/external/emails?'+q,reader.cookie),'FORBIDDEN',403);
  const history=ok(await get('/external/emails?'+q));
  assert.deepEqual([history.enabled,history.items.map(i=>[i.status,i.requested_by])],[true,[['accepted','Satın Alma Yöneticisi']]]);
  const audit=await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='external.process_emails' ORDER BY id`);
  assert.deepEqual(audit.map(a=>[a.action,a.after.status]),[['external.process-email.requested','pending'],['external.process-email.result','accepted']]);
 });

 await t.test('Supplier email: failed and unknown results, pending guard, retry limit, manual resolution',async()=>{
  const q=`document_type=purchase_order&document_id=${poExternal.id}&recipient=kalite@kaplama.test`;
  const send=async()=>{const p=ok(await get('/external/emails/preview?'+q)).item;
   return command('/external/emails',{document_type:'purchase_order',document_id:poExternal.id,recipient:'kalite@kaplama.test',preview_hash:p.preview_hash});};
  mail.next={status:'failed',provider_message_id:null,error_code:'BREVO_HTTP_400'};
  for(let i=0;i<3;i++) assert.deepEqual([ok(await send()).item.status,mail.calls.length],['failed',2+i]);
  fails(await send(),'EMAIL_RETRY_LIMIT',429);
  await rows(`UPDATE external.process_emails SET created_at=created_at-interval '6 minutes' WHERE status='failed'`);
  mail.next={status:'unknown',provider_message_id:null,error_code:'MAIL_OUTCOME_UNKNOWN'};
  const unknown=ok(await send()).item;
  assert.deepEqual([unknown.status,unknown.resolvable],['unknown',false]);
  fails(await send(),'EMAIL_ALREADY_PENDING',409);
  fails(await command(`/external/emails/${unknown.id}/actions/resolve`,{decision:'accepted',reason:'Brevo panelinde görüldü',provider_message_id:'<m@b>'}),'EMAIL_RESOLUTION_UNAVAILABLE',409);
  await rows(`UPDATE external.process_emails SET created_at=created_at-interval '16 minutes' WHERE id=CAST(:id AS bigint)`,{id:unknown.id});
  fails(await command(`/external/emails/${unknown.id}/actions/resolve`,{decision:'accepted',reason:'x'}),'EMAIL_MESSAGE_ID_REQUIRED',400);
  fails(await command(`/external/emails/${unknown.id}/actions/resolve`,{decision:'not_sent',reason:'x',provider_message_id:'<m@b>'}),'EMAIL_RESOLUTION_INVALID',400);
  // Aynı anda iki sonuçlandırma: yalnız biri.
  const results=await Promise.all([command(`/external/emails/${unknown.id}/actions/resolve`,{decision:'accepted',reason:'Brevo panelinde görüldü',provider_message_id:'<m@b>'}),
   command(`/external/emails/${unknown.id}/actions/resolve`,{decision:'not_sent',reason:'Gitmedi'})]);
  assert.equal(results.filter(r=>r.res.status===200).length,1,JSON.stringify(results.map(r=>r.data)));
  assert.equal(results.find(r=>r.res.status!==200).data.error,'EMAIL_RESOLUTION_UNAVAILABLE');
  const [row]=await rows(`SELECT status,resolved_by IS NOT NULL AS resolved FROM external.process_emails WHERE id=CAST(:id AS bigint)`,{id:unknown.id});
  assert.ok(['confirmed_accepted','confirmed_not_sent'].includes(row.status)&&row.resolved);
  mail.next=null;
  assert.equal(ok(await send()).item.status,'accepted');
 });

 await t.test('Supplier email: quote request changes after preview; dispatch email without customer data',async()=>{
  const created=ok(await command('/purchasing/supplier-quotes',{supplier_ids:[plating.id],reply_by:'2027-01-05',notes:'Fiyat ve termin bildiriniz.',
   lines:[{kind:'service',description:'Kaplama numunesi',quantity:'2'}]}),201);
  quote=(await get('/purchasing/supplier-quotes/'+created.items[0].id)).data.item;
  const p=ok(await get(`/external/emails/preview?document_type=supplier_quote&document_id=${quote.id}`)).item;
  assert.equal(p.subject,`${quote.number} Teklif talebi — ÖRNEK`);
  assert.ok(p.text_content.includes('Teklif son tarihi: 05.01.2027'));
  ok(await command(`/purchasing/supplier-quotes/${quote.id}/actions/request`,{version:quote.version,requested_on:'2026-12-15'}));
  fails(await command('/external/emails',{document_type:'supplier_quote',document_id:quote.id,recipient:p.recipient,preview_hash:p.preview_hash}),'EMAIL_PREVIEW_CHANGED',409);
  const fresh=ok(await get(`/external/emails/preview?document_type=supplier_quote&document_id=${quote.id}`)).item;
  assert.ok(fresh.text_content.includes('Tarih: 15.12.2026'));
  assert.equal(ok(await command('/external/emails',{document_type:'supplier_quote',document_id:quote.id,recipient:fresh.recipient,preview_hash:fresh.preview_hash})).item.status,'accepted');
  // Gönderim e-postası: parça, proses, standart, dönüş tarihi; müşteri adı / kodu yok.
  const d=ok(await get(`/external/emails/preview?document_type=dispatch&document_id=${dispatch.id}`)).item;
  assert.equal(d.subject,`${dispatch.number} Dış proses gönderimi — ÖRNEK`);
  for(const text of ['PRT-700','Kaplama · MIL-A-8625 Tip II','Beklenen dönüş: 20.12.2026',poExternal.number]) assert.ok(d.text_content.includes(text),text);
  for(const secret of ['Gizli Savunma','GZL']) assert.ok(!d.text_content.includes(secret),secret);
  assert.equal(ok(await command('/external/emails',{document_type:'dispatch',document_id:dispatch.id,recipient:d.recipient,preview_hash:d.preview_hash})).item.status,'accepted');
  assert.deepEqual(ok(await get(`/external/emails?document_type=dispatch&document_id=${dispatch.id}`,(await userWith('ext_mail_reader',['external.emails.read','external.dispatches.read'])).cookie)).items.length,1);
 });
});
