// İstemcinin gönderdiği tekrar koruması başlığının adı.
import { IDEMPOTENCY_HEADER } from '../../core/idempotency/execute.js';
// Async route hatalarını Express hata işleyicisine iletir.
const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// Komut bağlamı.
const context=req=>({actor:req.auth,requestId:req.requestId,idempotencyKey:req.get(IDEMPOTENCY_HEADER)});
// Komut sonucu; tekrar edilen istekte başlık.
function send(res,result) {
 if(result.replayed) res.set('Idempotency-Replayed','true');
 res.status(result.status).json(result.body);
}
// Parça ve iş emri uçlarının controller fonksiyonları.
export function createProductionController(service,plan) {
 return {
  // İş emri planı (Adım 10).
  planOptions:asyncHandler(async(_req,res)=>res.json(await plan.options())),
  getPlan:asyncHandler(async(req,res)=>res.json(await plan.getPlan(req.params.id))),
  planTemplate:asyncHandler(async(req,res)=>res.json(await plan.template(req.params.id,req.query))),
  planDocument:asyncHandler(async(req,res)=>res.json(await plan.document(req.params.id))),
  updatePlan:asyncHandler(async(req,res)=>send(res,await plan.updatePlan(context(req),req.params.id,req.body))),
  release:asyncHandler(async(req,res)=>send(res,await plan.release(context(req),req.params.id,req.body))),
  listParts:asyncHandler(async(req,res)=>res.json(await service.listParts(req.query))),
  getPart:asyncHandler(async(req,res)=>res.json(await service.getPart(req.params.id))),
  updatePart:asyncHandler(async(req,res)=>send(res,await service.updatePart(context(req),req.params.id,req.body))),
  listWorkOrders:asyncHandler(async(req,res)=>res.json(await service.listWorkOrders(req.query))),
  getWorkOrder:asyncHandler(async(req,res)=>res.json(await service.getWorkOrder(req.params.id))),
  markUrgent:asyncHandler(async(req,res)=>send(res,await service.markUrgent(context(req),req.params.id,req.body))),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / controller (HTTP ↔ servis). İş kuralı içermez.
 */
