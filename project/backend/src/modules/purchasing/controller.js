// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Tedarikçi uçlarının işleyicileri.
export function createPurchasingController(suppliers,requests,orders,evaluations,certificates) {
 return {
  listEvaluations:asyncHandler(async(req,res)=>res.json(await evaluations.list(req.query))),
  evaluationMetrics:asyncHandler(async(req,res)=>res.json(await evaluations.metrics(req.query))),
  getEvaluation:asyncHandler(async(req,res)=>res.json(await evaluations.detail(req.params.id))),
  createEvaluation:asyncHandler(async(req,res)=>send(res,await evaluations.create(context(req),req.body))),
  updateEvaluation:asyncHandler(async(req,res)=>send(res,await evaluations.update(context(req),req.params.id,req.body))),
  completeEvaluation:asyncHandler(async(req,res)=>send(res,await evaluations.complete(context(req),req.params.id,req.body))),
  addCertificate:asyncHandler(async(req,res)=>send(res,await certificates.add(context(req),req.params.id,req.body))),
  updateCertificate:asyncHandler(async(req,res)=>send(res,await certificates.update(context(req),req.params.id,req.params.certificateId,req.body))),
  removeCertificate:asyncHandler(async(req,res)=>send(res,await certificates.remove(context(req),req.params.id,req.params.certificateId,req.body))),
  listOrders:asyncHandler(async(req,res)=>res.json(await orders.list(req.query))),
  receivableOrderLines:asyncHandler(async(req,res)=>res.json(await orders.receivableLines(req.query))),
  getOrder:asyncHandler(async(req,res)=>res.json(await orders.detail(req.params.id))),
  orderStepOptions:asyncHandler(async(req,res)=>res.json(await orders.stepOptions(req.query))),
  orderDocument:asyncHandler(async(req,res)=>res.json(await orders.document(req.params.id))),
  createOrder:asyncHandler(async(req,res)=>send(res,await orders.create(context(req),req.body))),
  updateOrder:asyncHandler(async(req,res)=>send(res,await orders.update(context(req),req.params.id,req.body))),
  approveOrder:asyncHandler(async(req,res)=>send(res,await orders.approve(context(req),req.params.id,req.body))),
  returnOrderToDraft:asyncHandler(async(req,res)=>send(res,await orders.returnToDraft(context(req),req.params.id,req.body))),
  completeOrderService:asyncHandler(async(req,res)=>send(res,await orders.completeService(context(req),req.params.id,req.body))),
  setOrderPrices:asyncHandler(async(req,res)=>send(res,await orders.setPrices(context(req),req.params.id,req.body))),
  sendOrder:asyncHandler(async(req,res)=>send(res,await orders.send(context(req),req.params.id,req.body))),
  cancelOrder:asyncHandler(async(req,res)=>send(res,await orders.cancel(context(req),req.params.id,req.body))),
  listRequests:asyncHandler(async(req,res)=>res.json(await requests.list(req.query))),
  getRequest:asyncHandler(async(req,res)=>res.json(await requests.detail(req.params.id))),
  orderRequest:asyncHandler(async(req,res)=>send(res,await requests.order(context(req),req.params.id,req.body))),
  cancelRequest:asyncHandler(async(req,res)=>send(res,await requests.cancel(context(req),req.params.id,req.body))),
  listSuppliers:asyncHandler(async(req,res)=>res.json(await suppliers.list(req.query))),
  supplierCodePreview:asyncHandler(async(req,res)=>res.json(await suppliers.codePreview(req.query))),
  getSupplier:asyncHandler(async(req,res)=>res.json(await suppliers.detail(context(req),req.params.id))),
  createSupplier:asyncHandler(async(req,res)=>send(res,await suppliers.create(context(req),req.body))),
  updateSupplier:asyncHandler(async(req,res)=>send(res,await suppliers.update(context(req),req.params.id,req.body))),
  setSupplierApproval:asyncHandler(async(req,res)=>send(res,await suppliers.setApproval(context(req),req.params.id,req.body))),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / controller. req/res dönüşümü; iş kuralları suppliers.js, supplier-certificates.js, supplier-evaluations.js,
 * purchase-requests.js ve purchase-orders.js'te.
 */
