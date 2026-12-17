// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Dış proses uçlarının işleyicileri.
export function createExternalController(dispatches) {
 return {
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
