// İstemcinin gönderdiği tekrar koruması başlığının adı.
import { IDEMPOTENCY_HEADER } from '../../core/idempotency/execute.js';
// Async route hatalarını Express hata işleyicisine iletir.
const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// Komut bağlamı.
const context=req=>({actor:req.auth,requestId:req.requestId,idempotencyKey:req.get(IDEMPOTENCY_HEADER)});
// Komut sonucu; tekrar edilen istekte başlık.
function send(res,result) {
 // Saklanan yanıt.
 if(result.replayed) res.set('Idempotency-Replayed','true');
 // Kod ve gövde.
 res.status(result.status).json(result.body);
// send sonu.
}
// Müşteri ve şart uçlarının controller fonksiyonları.
export function createSalesController(service) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // Müşteriler.
  listCustomers:asyncHandler(async(req,res)=>res.json(await service.listCustomers(req.query))),
  codePreview:asyncHandler(async(req,res)=>res.json(await service.codePreview(req.query))),
  getCustomer:asyncHandler(async(req,res)=>res.json(await service.getCustomer(req.params.id))),
  createCustomer:asyncHandler(async(req,res)=>send(res,await service.createCustomer(context(req),req.body))),
  updateCustomer:asyncHandler(async(req,res)=>send(res,await service.updateCustomer(context(req),req.params.id,req.body))),
  // Şartlar.
  listRequirements:asyncHandler(async(req,res)=>res.json(await service.listRequirements(req.query))),
  getRequirement:asyncHandler(async(req,res)=>res.json(await service.getRequirement(req.params.id))),
  createRequirement:asyncHandler(async(req,res)=>send(res,await service.createRequirement(context(req),req.body))),
  updateRequirement:asyncHandler(async(req,res)=>send(res,await service.updateRequirement(context(req),req.params.id,req.body))),
 // Controller sonu.
 };
// createSalesController sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / controller (HTTP ↔ servis). İş kuralı içermez; komutlar {actor, requestId, idempotencyKey} bağlamıyla
 * servise gider, tekrar edilen komutta 'Idempotency-Replayed: true' eklenir.
 */
