// İstemcinin gönderdiği tekrar koruması başlığının adı.
import { IDEMPOTENCY_HEADER } from '../../core/idempotency/execute.js';
// Async route fonksiyonlarındaki hataları Express hata işleyicisine iletir.
const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// Komut bağlamı: işlemi yapan oturum, istek kimliği ve tekrar anahtarı.
const context=req=>({actor:req.auth,requestId:req.requestId,idempotencyKey:req.get(IDEMPOTENCY_HEADER)});
// HTTP isteklerini servis çağrılarına çeviren controller fonksiyonlarını üretir.
export function createSettingsController(service,companyProfile,processTypes) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // Firma profili okuma ve güncelleme (Adım 08).
  getCompanyProfile:asyncHandler(async(_req,res)=>res.json(await companyProfile.get())),
  updateCompanyProfile:asyncHandler(async(req,res)=>{
   const result=await companyProfile.update(context(req),req.body);
   if(result.replayed) res.set('Idempotency-Replayed','true');
   res.status(result.status).json(result.body);
  }),
  // Dış proses türleri (Adım 09).
  listProcessTypes:asyncHandler(async(_req,res)=>res.json(await processTypes.list())),
  createProcessType:asyncHandler(async(req,res)=>{
   const result=await processTypes.create(context(req),req.body);
   if(result.replayed) res.set('Idempotency-Replayed','true');
   res.status(result.status).json(result.body);
  }),
  updateProcessType:asyncHandler(async(req,res)=>{
   const result=await processTypes.update(context(req),req.params.id,req.body);
   if(result.replayed) res.set('Idempotency-Replayed','true');
   res.status(result.status).json(result.body);
  }),
  deleteProcessType:asyncHandler(async(req,res)=>{
   const result=await processTypes.remove(context(req),req.params.id,req.body);
   if(result.replayed) res.set('Idempotency-Replayed','true');
   res.status(result.status).json(result.body);
  }),
  // GET /failed-deliveries.
  listFailedDeliveries:asyncHandler(async(req,res)=>res.json(await service.listFailedDeliveries(req.query))),
  // GET /failed-deliveries/:id.
  getFailedDelivery:asyncHandler(async(req,res)=>res.json(await service.getFailedDelivery(req.params.id))),
  // POST /failed-deliveries/:id/actions/retry; tekrar edilen istekte başlıkla belirtilir.
  retryFailedDelivery:asyncHandler(async(req,res)=>{
   // Komut sonucu.
   const result=await service.retryFailedDelivery(context(req),req.params.id,req.body);
   // Saklanan yanıt döndüyse istemci bilir.
   if(result.replayed) res.set('Idempotency-Replayed','true');
   // İlk yanıtın kodu ve gövdesi.
   res.status(result.status).json(result.body);
  // retryFailedDelivery sonu.
  }),
 // Controller nesnesi sonu.
 };
// createSettingsController sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / controller (HTTP ↔ servis çevirisi). İş kuralı içermez.
 * Liste yanıtı {items, next_before_id}, ayrıntı ve komut yanıtı {item}. Komut bağlamı {actor, requestId, idempotencyKey}.
 */
