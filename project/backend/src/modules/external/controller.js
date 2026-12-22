// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Dış proses uçlarının işleyicileri.
export function createExternalController(dispatches,{orders,processTypes,emails}={}) {
 return {
  // Tedarikçiye giden e-posta (K-114).
  listEmails:asyncHandler(async(req,res)=>res.json(await emails.list(context(req),req.query))),
  previewEmail:asyncHandler(async(req,res)=>res.json(await emails.preview(context(req),req.query))),
  sendEmail:asyncHandler(async(req,res)=>send(res,await emails.send(context(req),req.body))),
  resolveEmail:asyncHandler(async(req,res)=>send(res,await emails.resolve(context(req),req.params.id,req.body))),
  // Dış proses siparişleri (satın alma siparişinin fiyatsız görünümü) ve dış proses türleri (settings servisi).
  listOrders:asyncHandler(async(req,res)=>res.json(await orders.list(req.query))),
  getOrder:asyncHandler(async(req,res)=>res.json(await orders.detail(req.params.id))),
  listProcessTypes:asyncHandler(async(_req,res)=>res.json(await processTypes.list())),
  createProcessType:asyncHandler(async(req,res)=>send(res,await processTypes.create(context(req),req.body))),
  updateProcessType:asyncHandler(async(req,res)=>send(res,await processTypes.update(context(req),req.params.id,req.body))),
  listDispatches:asyncHandler(async(req,res)=>res.json(await dispatches.list(req.query))),
  readyDispatches:asyncHandler(async(req,res)=>res.json(await dispatches.ready(req.query))),
  getDispatch:asyncHandler(async(req,res)=>res.json(await dispatches.detail(req.params.id))),
  createDispatch:asyncHandler(async(req,res)=>send(res,await dispatches.create(context(req),req.body))),
  closeLoss:asyncHandler(async(req,res)=>send(res,await dispatches.closeLoss(context(req),req.params.id,req.body))),
  cancelDispatch:asyncHandler(async(req,res)=>send(res,await dispatches.cancel(context(req),req.params.id,req.body))),
  receiveDispatch:asyncHandler(async(req,res)=>send(res,await dispatches.receive(context(req),req.params.id,req.body))),
  listReceipts:asyncHandler(async(req,res)=>res.json(await dispatches.receipts(req.query))),
  getReceipt:asyncHandler(async(req,res)=>res.json(await dispatches.receiptDetail(req.params.id))),
  decideReceipt:asyncHandler(async(req,res)=>send(res,await dispatches.decide(context(req),req.params.id,req.body))),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / controller. req/res dönüşümü; iş kuralları dispatches.js'te.
 */
