// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Müşteri ve şart uçlarının controller fonksiyonları.
export function createSalesController(service,quotes,orders,shipments=null,quoteMail=null,returns=null) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // Müşteriler.
  listCustomers:asyncHandler(async(req,res)=>res.json(await service.listCustomers(req.query))),
  codePreview:asyncHandler(async(req,res)=>res.json(await service.codePreview(req.query))),
  getCustomer:asyncHandler(async(req,res)=>res.json(await service.getCustomer(context(req),req.params.id))),
  createCustomer:asyncHandler(async(req,res)=>send(res,await service.createCustomer(context(req),req.body))),
  updateCustomer:asyncHandler(async(req,res)=>send(res,await service.updateCustomer(context(req),req.params.id,req.body))),
  // Şartlar.
  listRequirements:asyncHandler(async(req,res)=>res.json(await service.listRequirements(req.query))),
  getRequirement:asyncHandler(async(req,res)=>res.json(await service.getRequirement(req.params.id))),
  createRequirement:asyncHandler(async(req,res)=>send(res,await service.createRequirement(context(req),req.body))),
  updateRequirement:asyncHandler(async(req,res)=>send(res,await service.updateRequirement(context(req),req.params.id,req.body))),
  // Teklif (Adım 08).
  listQuotes:asyncHandler(async(req,res)=>res.json(await quotes.listQuotes(req.query))),
  getQuote:asyncHandler(async(req,res)=>res.json(await quotes.getQuote(context(req),req.params.id))),
  listQuoteRevisions:asyncHandler(async(req,res)=>res.json(await quotes.listRevisions(req.params.id))),
  getQuoteRevision:asyncHandler(async(req,res)=>res.json(await quotes.getRevision(context(req),req.params.id,req.params.revision))),
  getQuoteDocument:asyncHandler(async(req,res)=>res.json(await quotes.getDocument(context(req),req.params.id))),
  quoteEmailPreview:asyncHandler(async(req,res)=>res.json(await quoteMail.preview(context(req),req.params.id,req.query))),
  quoteEmailHistory:asyncHandler(async(req,res)=>res.json(await quoteMail.history(context(req),req.params.id))),
  quoteEmailAttachment:asyncHandler(async(req,res)=>res.json(await quoteMail.attachment(context(req),req.params.id,req.params.deliveryId))),
  quoteEmailSend:asyncHandler(async(req,res)=>{const result=await quoteMail.send(context(req),req.params.id,req.body);if(result.replayed)res.set('Idempotency-Replayed','true');res.status(result.replayed?200:201).json(result);}),
  quoteEmailResolve:asyncHandler(async(req,res)=>send(res,await quoteMail.resolve(context(req),req.params.id,req.params.deliveryId,req.body))),
  listMaterialPrices:asyncHandler(async(_req,res)=>res.json(await quotes.listMaterialPrices())),
  createQuote:asyncHandler(async(req,res)=>send(res,await quotes.createQuote(context(req),req.body))),
  updateQuote:asyncHandler(async(req,res)=>send(res,await quotes.updateQuote(context(req),req.params.id,req.body))),
  sendQuote:asyncHandler(async(req,res)=>send(res,await quotes.sendQuote(context(req),req.params.id,req.body))),
  reviseQuote:asyncHandler(async(req,res)=>send(res,await quotes.reviseQuote(context(req),req.params.id,req.body))),
  acceptQuote:asyncHandler(async(req,res)=>send(res,await quotes.acceptQuote(context(req),req.params.id,req.body))),
  rejectQuote:asyncHandler(async(req,res)=>send(res,await quotes.rejectQuote(context(req),req.params.id,req.body))),
  cancelQuote:asyncHandler(async(req,res)=>send(res,await quotes.cancelQuote(context(req),req.params.id,req.body))),
  copyQuote:asyncHandler(async(req,res)=>send(res,await quotes.copyQuote(context(req),req.params.id,req.body))),
  convertQuote:asyncHandler(async(req,res)=>send(res,await orders.convertQuote(context(req),req.params.id,req.body))),
  // Sipariş (Adım 09).
  listOrders:asyncHandler(async(req,res)=>res.json(await orders.listOrders(req.query))),
  listOrderProcessTypes:asyncHandler(async(_req,res)=>res.json(await orders.listProcessTypes())),
  getOrder:asyncHandler(async(req,res)=>res.json(await orders.getOrder(req.params.id))),
  getOrderDocument:asyncHandler(async(req,res)=>res.json(await orders.getDocument(context(req),req.params.id))),
  updateOrder:asyncHandler(async(req,res)=>send(res,await orders.updateOrder(context(req),req.params.id,req.body))),
  confirmOrder:asyncHandler(async(req,res)=>send(res,await orders.confirmOrder(context(req),req.params.id,req.body))),
  setCustomerPo:asyncHandler(async(req,res)=>send(res,await orders.setCustomerPo(context(req),req.params.id,req.body))),
  changeOrderDue:asyncHandler(async(req,res)=>send(res,await orders.changeOrderDue(context(req),req.params.id,req.body))),
  cancelOrder:asyncHandler(async(req,res)=>send(res,await orders.cancelOrder(context(req),req.params.id,req.body))),
  updateOrderLine:asyncHandler(async(req,res)=>send(res,await orders.updateLineInfo(context(req),req.params.id,req.params.lineId,req.body))),
  changeOrderLineDue:asyncHandler(async(req,res)=>send(res,await orders.changeDue(context(req),req.params.id,req.params.lineId,req.body))),
  cancelOrderLine:asyncHandler(async(req,res)=>send(res,await orders.cancelLine(context(req),req.params.id,req.params.lineId,req.body))),
  // Sevkiyat (Adım 12).
  listShipments:asyncHandler(async(req,res)=>res.json(await shipments.list(req.query))),
  readyShipments:asyncHandler(async(req,res)=>res.json(await shipments.ready(req.query))),
  getShipment:asyncHandler(async(req,res)=>res.json(await shipments.detail(req.params.id))),
  createShipment:asyncHandler(async(req,res)=>send(res,await shipments.create(context(req),req.body))),
  approveShipment:asyncHandler(async(req,res)=>send(res,await shipments.approve(context(req),req.params.id,req.body))),
  inspectShipment:asyncHandler(async(req,res)=>send(res,await shipments.inspect(context(req),req.params.id,req.body))),
  shipShipment:asyncHandler(async(req,res)=>send(res,await shipments.ship(context(req),req.params.id,req.body))),
  cancelShipment:asyncHandler(async(req,res)=>send(res,await shipments.cancel(context(req),req.params.id,req.body))),
  // Müşteri iadesi (K-115).
  listReturns:asyncHandler(async(req,res)=>res.json(await returns.list(req.query))),
  returnableShipments:asyncHandler(async(req,res)=>res.json(await returns.shipments(req.query))),
  getReturn:asyncHandler(async(req,res)=>res.json(await returns.detail(req.params.id))),
  createReturn:asyncHandler(async(req,res)=>send(res,await returns.create(context(req),req.body))),
  receiveReturn:asyncHandler(async(req,res)=>send(res,await returns.receive(context(req),req.params.id,req.body))),
  closeReturn:asyncHandler(async(req,res)=>send(res,await returns.close(context(req),req.params.id,req.body))),
  cancelReturn:asyncHandler(async(req,res)=>send(res,await returns.cancel(context(req),req.params.id,req.body))),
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
