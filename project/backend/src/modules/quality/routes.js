// Dosya akışını yanıta bağlamak için.
import { pipeline } from 'node:stream/promises';
// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Async hata iletimi (ortak HTTP yardımcısı).
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Uç izinleri.
import { QUALITY_PERMISSIONS as P } from './policies.js';
// contract.json'da tanımlı ama henüz uygulanmamış kalite kaynakları (501); bunların dışındaki bilinmeyen adresler 404.
const PLANNED=['/inspections'];
// /api/v1/quality altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createQualityRouter(nonconformances,controlPlans,correctiveActions,faiReports,audits,cmmPrograms,columnMappings,holds,reviews,risks,scrap,suspectMaterial,documents,objectives,complaints,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Uygunsuzluk raporları (Adım 11): liste ve ayrıntı (rapor çıktısı).
 router.get('/nonconformances',requirePermission(P.nonconformancesRead),asyncHandler(async(req,res)=>res.json(await nonconformances.list(req.query))));
 router.get('/nonconformances/:id',requirePermission(P.nonconformancesRead),asyncHandler(async(req,res)=>res.json(await nonconformances.detail(req.params.id))));
 // Balon listeleri (K-090): parça revizyonları, revizyonun listesi ve bütün listenin kaydı.
 router.get('/control-plans',requirePermission(P.controlPlansRead),asyncHandler(async(req,res)=>res.json(await controlPlans.list(req.query))));
 router.get('/control-plans/part-revisions/:id',requirePermission(P.controlPlansRead),asyncHandler(async(req,res)=>res.json(await controlPlans.detail(req.params.id))));
 router.post('/control-plans/part-revisions/:id/actions/save',requirePermission(P.controlPlansUpdate),
  asyncHandler(async(req,res)=>send(res,await controlPlans.save(context(req),req.params.id,req.body))));
 // DÖF (CAPA, K-094): liste, sorumlu seçenekleri, ayrıntı, UYG'den açma ve komutlar.
 router.get('/corrective-actions',requirePermission(P.correctiveActionsRead),asyncHandler(async(req,res)=>res.json(await correctiveActions.list(req.query,req.auth))));
 router.get('/corrective-actions/owners',requirePermission(P.correctiveActionsRead),asyncHandler(async(req,res)=>res.json(await correctiveActions.owners(req.query))));
 router.get('/corrective-actions/:id',requirePermission(P.correctiveActionsRead),asyncHandler(async(req,res)=>res.json(await correctiveActions.detail(req.params.id))));
 router.post('/corrective-actions',requirePermission(P.correctiveActionsCreate),asyncHandler(async(req,res)=>send(res,await correctiveActions.create(context(req),req.body))));
 const action=(name,permission,work)=>router.post('/corrective-actions/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 action('assign',P.correctiveActionsAssign,correctiveActions.assign);
 action('save-step',P.correctiveActionsUpdate,correctiveActions.saveStep);
 action('add-evidence',P.correctiveActionsUpdate,correctiveActions.addEvidence);
 action('verify-effectiveness',P.correctiveActionsVerify,correctiveActions.verifyEffectiveness);
 action('close',P.correctiveActionsClose,correctiveActions.close);
 action('cancel',P.correctiveActionsClose,correctiveActions.cancel);
 // FAI raporu (K-107): liste, FAI bekleyen iş emirleri, ayrıntı, açma ve komutlar. candidates, :id'den önce tanımlanır.
 router.get('/fai-reports',requirePermission(P.faiRead),asyncHandler(async(req,res)=>res.json(await faiReports.list(req.query))));
 router.get('/fai-reports/candidates',requirePermission(P.faiCreate),asyncHandler(async(_req,res)=>res.json(await faiReports.candidates())));
 router.get('/fai-reports/:id',requirePermission(P.faiRead),asyncHandler(async(req,res)=>res.json(await faiReports.detail(req.params.id))));
 router.post('/fai-reports',requirePermission(P.faiCreate),asyncHandler(async(req,res)=>send(res,await faiReports.create(context(req),req.body))));
 const fai=(name,permission,work)=>router.post('/fai-reports/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 fai('update',P.faiCreate,faiReports.update);
 fai('refill',P.faiCreate,faiReports.refill);
 fai('cancel',P.faiCreate,faiReports.cancel);
 fai('submit',P.faiSubmit,faiReports.submit);
 fai('approve',P.faiApprove,faiReports.approve);
 fai('reject',P.faiApprove,faiReports.reject);
 // Denetimler (K-118): liste, denetçi seçenekleri, ayrıntı, planlama ve komutlar. auditors, :id'den önce tanımlanır.
 // Dosya yükleme ve indirme (ortak: denetim, doküman).
 const receiveFile=service=>asyncHandler(async(req,res)=>{
  if(!req.is('application/octet-stream')) throw new HttpError(415,'FILE_TYPE_NOT_ALLOWED');
  res.status(201).json({file:await service.upload(context(req),req.query.name,req)});});
 async function sendFile(res,file) {
  res.attachment(file.name);res.set({'Content-Type':'application/octet-stream','Content-Length':String(file.size)});
  await pipeline(file.stream(),res).catch(error=>{if(!res.headersSent) throw error;});
 }
 router.get('/audits',requirePermission(P.auditsRead),asyncHandler(async(req,res)=>res.json(await audits.list(req.query))));
 router.get('/audits/auditors',requirePermission(P.auditsRead),asyncHandler(async(_req,res)=>res.json(await audits.auditors())));
 router.post('/audits/files',requirePermission(P.auditsRecord),receiveFile(audits));
 router.get('/audits/files/:id/file',requirePermission(P.auditsRead),asyncHandler(async(req,res)=>sendFile(res,await audits.file(req.params.id))));
 router.get('/audits/:id',requirePermission(P.auditsRead),asyncHandler(async(req,res)=>res.json(await audits.detail(req.params.id))));
 router.post('/audits',requirePermission(P.auditsCreate),asyncHandler(async(req,res)=>send(res,await audits.create(context(req),req.body))));
 const auditAction=(name,permission,work)=>router.post('/audits/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 auditAction('update',P.auditsCreate,audits.update);
 auditAction('cancel',P.auditsCreate,audits.cancel);
 auditAction('perform',P.auditsRecord,audits.perform);
 auditAction('record-finding',P.auditsRecord,audits.recordFinding);
 auditAction('update-finding',P.auditsRecord,audits.updateFinding);
 auditAction('close-finding',P.auditsRecord,audits.closeFinding);
 auditAction('add-file',P.auditsRecord,audits.addFile);
 auditAction('remove-file',P.auditsRecord,audits.removeFile);
 auditAction('close',P.auditsClose,audits.close);
 // CMM programları (K-119): liste, seçenekler, ayrıntı, kayıt, düzeltme, geçersiz yapma. options, :id'den önce tanımlanır.
 router.get('/cmm-programs',requirePermission(P.cmmRead),asyncHandler(async(req,res)=>res.json(await cmmPrograms.list(req.query))));
 router.get('/cmm-programs/options',requirePermission(P.cmmManage),asyncHandler(async(req,res)=>res.json(await cmmPrograms.options(req.query))));
 router.get('/cmm-programs/:id',requirePermission(P.cmmRead),asyncHandler(async(req,res)=>res.json(await cmmPrograms.detail(req.params.id))));
 router.post('/cmm-programs',requirePermission(P.cmmManage),asyncHandler(async(req,res)=>send(res,await cmmPrograms.create(context(req),req.body))));
 router.post('/cmm-programs/:id/actions/update',requirePermission(P.cmmManage),asyncHandler(async(req,res)=>send(res,await cmmPrograms.update(context(req),req.params.id,req.body))));
 router.post('/cmm-programs/:id/actions/obsolete',requirePermission(P.cmmManage),asyncHandler(async(req,res)=>send(res,await cmmPrograms.obsolete(context(req),req.params.id,req.body))));
 // CMM rapor sütun eşleme şablonları (K-120).
 router.get('/column-mappings',requirePermission(P.mappingsRead),asyncHandler(async(req,res)=>res.json(await columnMappings.list(req.query))));
 router.get('/column-mappings/:id',requirePermission(P.mappingsRead),asyncHandler(async(req,res)=>res.json(await columnMappings.detail(req.params.id))));
 router.post('/column-mappings',requirePermission(P.mappingsManage),asyncHandler(async(req,res)=>send(res,await columnMappings.create(context(req),req.body))));
 router.post('/column-mappings/:id/actions/update',requirePermission(P.mappingsManage),asyncHandler(async(req,res)=>send(res,await columnMappings.update(context(req),req.params.id,req.body))));
 // Kalite blokajı (K-121).
 router.get('/holds',requirePermission(P.holdsRead),asyncHandler(async(req,res)=>res.json(await holds.list(req.query))));
 router.get('/holds/options',requirePermission(P.holdsCreate),asyncHandler(async(req,res)=>res.json(await holds.options(req.query))));
 router.get('/holds/:id',requirePermission(P.holdsRead),asyncHandler(async(req,res)=>res.json(await holds.detail(req.params.id))));
 router.post('/holds',requirePermission(P.holdsCreate),asyncHandler(async(req,res)=>send(res,await holds.create(context(req),req.body))));
 router.post('/holds/:id/actions/decide',requirePermission(P.holdsRelease),asyncHandler(async(req,res)=>send(res,await holds.decide(context(req),req.params.id,req.body))));
 // Yönetim gözden geçirmesi (K-123): liste, bütün kararlar, personel seçenekleri, ayrıntı, planlama ve komutlar. actions / staff, :id'den önce tanımlanır.
 router.get('/management-reviews',requirePermission(P.reviewsRead),asyncHandler(async(req,res)=>res.json(await reviews.list(req.query))));
 router.get('/management-reviews/actions',requirePermission(P.reviewsRead),asyncHandler(async(req,res)=>res.json(await reviews.actions(req.query))));
 router.get('/management-reviews/staff',requirePermission(P.reviewsRead),asyncHandler(async(_req,res)=>res.json(await reviews.staff())));
 router.get('/management-reviews/:id',requirePermission(P.reviewsRead),asyncHandler(async(req,res)=>res.json(await reviews.detail(req.params.id))));
 router.post('/management-reviews',requirePermission(P.reviewsCreate),asyncHandler(async(req,res)=>send(res,await reviews.create(context(req),req.body))));
 const reviewAction=(name,permission,work)=>router.post('/management-reviews/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 reviewAction('update',P.reviewsCreate,reviews.update);
 reviewAction('cancel',P.reviewsCreate,reviews.cancel);
 reviewAction('save-comments',P.reviewsRecord,reviews.saveComments);
 reviewAction('hold',P.reviewsRecord,reviews.hold);
 reviewAction('add-action',P.reviewsRecord,reviews.addAction);
 reviewAction('update-action',P.reviewsRecord,reviews.updateAction);
 reviewAction('complete-action',P.reviewsRecord,reviews.completeAction);
 reviewAction('close',P.reviewsClose,reviews.close);
 // Risk ve fırsat kaydı (K-124): liste, özet, personel seçenekleri, ayrıntı, ekleme ve komutlar. summary / staff, :id'den önce tanımlanır.
 // Kalite hedefleri (K-133).
 router.get('/objectives',requirePermission(P.objectivesRead),asyncHandler(async(req,res)=>res.json(await objectives.list(req.query))));
 router.get('/objectives/staff',requirePermission(P.objectivesRead),asyncHandler(async(_req,res)=>res.json(await objectives.staff())));
 router.get('/objectives/:id',requirePermission(P.objectivesRead),asyncHandler(async(req,res)=>res.json(await objectives.detail(req.params.id))));
 router.post('/objectives',requirePermission(P.objectivesManage),asyncHandler(async(req,res)=>send(res,await objectives.create(context(req),req.body))));
 const objectiveAction=(name,permission,work)=>router.post('/objectives/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 objectiveAction('update',P.objectivesManage,objectives.update);
 objectiveAction('record-result',P.objectivesManage,objectives.recordResult);
 objectiveAction('recalculate',P.objectivesManage,objectives.recalculate);
 objectiveAction('explain',P.objectivesExplain,objectives.explain);
 objectiveAction('close',P.objectivesManage,objectives.close);
 objectiveAction('cancel',P.objectivesManage,objectives.cancel);
 // Müşteri şikâyetleri (K-142). options / links, :id'den önce. Karar, yapılan, cevap ve kapanışta "sorumlusu mu?" denetimi serviste.
 router.get('/complaints',requirePermission(P.complaintsRead),asyncHandler(async(req,res)=>res.json(await complaints.list(req.query))));
 router.get('/complaints/options',requirePermission(P.complaintsManage),asyncHandler(async(_req,res)=>res.json(await complaints.options())));
 router.get('/complaints/links',requirePermission(P.complaintsManage),asyncHandler(async(req,res)=>res.json(await complaints.links(req.query))));
 router.get('/complaints/:id',requirePermission(P.complaintsRead),asyncHandler(async(req,res)=>res.json(await complaints.detail(req.auth,req.params.id))));
 router.post('/complaints',requirePermission(P.complaintsManage),asyncHandler(async(req,res)=>send(res,await complaints.create(context(req),req.body))));
 const complaintAction=(name,permission,work)=>router.post('/complaints/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 complaintAction('update',P.complaintsManage,complaints.update);
 complaintAction('decide',P.complaintsRead,complaints.decide);
 complaintAction('record-action',P.complaintsRead,complaints.recordAction);
 complaintAction('record-answer',P.complaintsRead,complaints.recordAnswer);
 complaintAction('close',P.complaintsRead,complaints.close);
 complaintAction('cancel',P.complaintsManage,complaints.cancel);
 router.get('/risks',requirePermission(P.risksRead),asyncHandler(async(req,res)=>res.json(await risks.list(req.query))));
 router.get('/risks/summary',requirePermission(P.risksRead),asyncHandler(async(_req,res)=>res.json(await risks.summary())));
 router.get('/risks/staff',requirePermission(P.risksRead),asyncHandler(async(_req,res)=>res.json(await risks.staff())));
 router.get('/risks/:id',requirePermission(P.risksRead),asyncHandler(async(req,res)=>res.json(await risks.detail(req.params.id))));
 router.post('/risks',requirePermission(P.risksManage),asyncHandler(async(req,res)=>send(res,await risks.create(context(req),req.body))));
 const riskAction=(name,permission,work)=>router.post('/risks/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 riskAction('update',P.risksManage,risks.update);
 riskAction('review',P.risksManage,risks.review);
 riskAction('add-action',P.risksManage,risks.addAction);
 riskAction('update-action',P.risksManage,risks.updateAction);
 riskAction('complete-action',P.risksManage,risks.completeAction);
 riskAction('close',P.risksClose,risks.close);
 // Hurda (K-125): kayıtlar, seçenekler, partiler, rapor, satışlar; options / lots / report / sales, :id'den önce tanımlanır.
 router.get('/scrap',requirePermission(P.scrapRead),asyncHandler(async(req,res)=>res.json(await scrap.list(req.query))));
 router.get('/scrap/options',requirePermission(P.scrapRead),asyncHandler(async(_req,res)=>res.json(await scrap.options())));
 router.get('/scrap/lots',requirePermission(P.scrapManage),asyncHandler(async(req,res)=>res.json(await scrap.lots(req.query))));
 router.get('/scrap/report',requirePermission(P.scrapRead),asyncHandler(async(req,res)=>res.json(await scrap.report(req.query))));
 router.get('/scrap/sales',requirePermission(P.scrapRead),asyncHandler(async(req,res)=>res.json(await scrap.sales(req.query))));
 router.post('/scrap/sales',requirePermission(P.scrapSales),asyncHandler(async(req,res)=>send(res,await scrap.createSale(context(req),req.body))));
 router.post('/scrap/sales/:id/actions/cancel',requirePermission(P.scrapSales),asyncHandler(async(req,res)=>send(res,await scrap.cancelSale(context(req),req.params.id,req.body))));
 router.get('/scrap/:id',requirePermission(P.scrapRead),asyncHandler(async(req,res)=>res.json(await scrap.detail(req.params.id))));
 router.post('/scrap',requirePermission(P.scrapManage),asyncHandler(async(req,res)=>send(res,await scrap.create(context(req),req.body))));
 for(const [name,work] of [['quarantine',scrap.quarantine],['destroy',scrap.destroy],['set-cost',scrap.setCost]])
  router.post('/scrap/:id/actions/'+name,requirePermission(P.scrapManage),asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 // Şüpheli malzeme (K-128): liste, adaylar, ayrıntı, açma, karar, iş emrinin sevk engelini kaldırma, bildirim. options, :id'den önce tanımlanır.
 router.get('/suspect-material',requirePermission(P.suspectRead),asyncHandler(async(req,res)=>res.json(await suspectMaterial.list(req.query))));
 router.get('/suspect-material/options',requirePermission(P.suspectCreate),asyncHandler(async(req,res)=>res.json(await suspectMaterial.options(req.query))));
 router.get('/suspect-material/:id',requirePermission(P.suspectRead),asyncHandler(async(req,res)=>res.json(await suspectMaterial.detail(req.params.id))));
 router.post('/suspect-material',requirePermission(P.suspectCreate),asyncHandler(async(req,res)=>send(res,await suspectMaterial.create(context(req),req.body))));
 for(const [name,permission,work] of [['decide',P.suspectDecide,suspectMaterial.decide],['clear-work-order',P.suspectDecide,suspectMaterial.clearWorkOrder],['notify',P.suspectCreate,suspectMaterial.notify]])
  router.post('/suspect-material/:id/actions/'+name,requirePermission(permission),asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 // Doküman yönetimi (K-130): liste, seçenekler, diğer ekranların bağlı belgeleri, dosya yükleme (ham gövde) / indirme, komutlar. Sabit yollar :id'den önce tanımlanır.
 router.get('/documents',requirePermission(P.documentsRead),asyncHandler(async(req,res)=>res.json(await documents.list(req.query,req.auth))));
 router.get('/documents/options',requirePermission(P.documentsCreate),asyncHandler(async(req,res)=>res.json(await documents.options(req.query))));
 router.get('/documents/linked',requirePermission(P.documentsRead),asyncHandler(async(req,res)=>res.json(await documents.linked(req.query))));
 router.post('/documents/files',requirePermission(P.documentsCreate),receiveFile(documents));
 router.get('/documents/revisions/:id/file',requirePermission(P.documentsRead),asyncHandler(async(req,res)=>sendFile(res,await documents.file(req.params.id,req.auth))));
 router.get('/documents/:id',requirePermission(P.documentsRead),asyncHandler(async(req,res)=>res.json(await documents.detail(req.params.id,req.auth))));
 router.post('/documents',requirePermission(P.documentsCreate),asyncHandler(async(req,res)=>send(res,await documents.create(context(req),req.body))));
 for(const [name,permission,work] of [['update',P.documentsCreate,documents.update],['revise',P.documentsCreate,documents.revise],['review',P.documentsCreate,documents.review],
  ['release',P.documentsRelease,documents.release],['reject',P.documentsRelease,documents.reject],['obsolete',P.documentsObsolete,documents.obsolete]])
  router.post('/documents/:id/actions/'+name,requirePermission(permission),asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 // Planlanan kalite kaynakları henüz uygulanmadı (sahte başarı yok); diğer modüllerle aynı biçimde tanımsız adres 404.
 for(const path of PLANNED) router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / route tanımları. app.js bunu /api/v1/quality altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin (403) → işleyici. Yalnız uygunsuzluk okuma uçları uygulandı; contract.json'daki
 * diğer kalite kaynakları 501, tanımsız adresler (uygunsuzlukta POST/DELETE dahil) 404 döner.
 */
