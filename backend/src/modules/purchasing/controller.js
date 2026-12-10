// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Tedarikçi uçlarının işleyicileri.
export function createPurchasingController(suppliers,requests,orders) {
 return {
  listOrders:asyncHandler(async(req,res)=>res.json(await orders.list(req.query))),
  receivableOrderLines:asyncHandler(async(req,res)=>res.json(await orders.receivableLines(req.query))),
  getOrder:asyncHandler(async(req,res)=>res.json(await orders.detail(req.params.id))),
  orderDocument:asyncHandler(async(req,res)=>res.json(await orders.document(req.params.id))),
  createOrder:asyncHandler(async(req,res)=>send(res,await orders.create(context(req),req.body))),
  updateOrder:asyncHandler(async(req,res)=>send(res,await orders.update(context(req),req.params.id,req.body))),
  approveOrder:asyncHandler(async(req,res)=>send(res,await orders.approve(context(req),req.params.id,req.body))),
  returnOrderToDraft:asyncHandler(async(req,res)=>send(res,await orders.returnToDraft(context(req),req.params.id,req.body))),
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
 * Katman: purchasing modülü / controller. req/res dönüşümü; iş kuralları suppliers.js'te.
 */
