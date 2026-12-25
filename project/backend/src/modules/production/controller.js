// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Parça ve iş emri uçlarının controller fonksiyonları.
export function createProductionController(service,plan,shop,machines=null,tracking=null,planning=null,engineering=null) {
 return {
  // Planlama (Adım 25, K-108): çizelge ve tezgâh sırası.
  schedule:asyncHandler(async(_req,res)=>res.json(await planning.schedule())),
  saveSequence:asyncHandler(async(req,res)=>send(res,await planning.saveSequence(context(req),req.params.id,req.body))),
  // Üretim / Parça Takip Tablosu (salt okuma).
  tracking:asyncHandler(async(req,res)=>res.json(await tracking.list(req.query))),
  // Makine panosu (salt okuma).
  machineBoard:asyncHandler(async(_req,res)=>res.json(await machines.board())),
  // Atölye (Adım 11).
  shopStaff:asyncHandler(async(_req,res)=>res.json(await shop.staffList())),
  shopBoard:asyncHandler(async(req,res)=>res.json(await shop.board(req.query))),
  shopInbox:asyncHandler(async(req,res)=>res.json(await shop.inbox(req.query))),
  shopOperation:asyncHandler(async(req,res)=>res.json(await shop.operation(req.params.id))),
  progress:asyncHandler(async(req,res)=>res.json(await shop.progress(req.params.id))),
  changePin:asyncHandler(async(req,res)=>send(res,await shop.changePin(context(req),req.body))),
  start:asyncHandler(async(req,res)=>send(res,await shop.start(context(req),req.params.id,req.body))),
  newSetup:asyncHandler(async(req,res)=>send(res,await shop.newSetup(context(req),req.params.id,req.body))),
  record:asyncHandler(async(req,res)=>send(res,await shop.record(context(req),req.params.id,req.body))),
  complete:asyncHandler(async(req,res)=>send(res,await shop.complete(context(req),req.params.id,req.body))),
  measureFirstPiece:asyncHandler(async(req,res)=>send(res,await shop.measureFirstPiece(context(req),req.params.id,req.body))),
  decideFirstPiece:asyncHandler(async(req,res)=>send(res,await shop.decideFirstPiece(context(req),req.params.id,req.body))),
  checkEntry:asyncHandler(async(req,res)=>send(res,await shop.checkEntry(context(req),req.params.id,req.body))),
  disposition:asyncHandler(async(req,res)=>send(res,await shop.disposition(context(req),req.params.id,req.body))),
  closeRework:asyncHandler(async(req,res)=>send(res,await shop.closeRework(context(req),req.params.id,req.body))),
  requestSkip:asyncHandler(async(req,res)=>send(res,await shop.requestSkip(context(req),req.params.id,req.body))),
  withdrawSkip:asyncHandler(async(req,res)=>send(res,await shop.withdrawSkip(context(req),req.params.id,req.body))),
  skipRequests:asyncHandler(async(req,res)=>res.json(await shop.skipRequests(req.auth,req.query))),
  decideSkip:asyncHandler(async(req,res)=>send(res,await shop.decideSkip(context(req),req.params.id,req.body))),
  cancelEntry:asyncHandler(async(req,res)=>send(res,await shop.cancelEntry(context(req),req.params.id,req.body))),
  // İş emri planı (Adım 10).
  planOptions:asyncHandler(async(_req,res)=>res.json(await plan.options())),
  getPlan:asyncHandler(async(req,res)=>res.json(await plan.getPlan(req.params.id))),
  routeHistory:asyncHandler(async(req,res)=>res.json(await plan.routeHistory(req.params.id,req.query))),
  planTemplate:asyncHandler(async(req,res)=>res.json(await plan.template(req.params.id,req.query))),
  planDocument:asyncHandler(async(req,res)=>res.json(await plan.document(req.params.id))),
  updatePlan:asyncHandler(async(req,res)=>send(res,await plan.updatePlan(context(req),req.params.id,req.body))),
  release:asyncHandler(async(req,res)=>send(res,await plan.release(context(req),req.params.id,req.body))),
  listParts:asyncHandler(async(req,res)=>res.json(await service.listParts(req.query))),
  listRevisions:asyncHandler(async(req,res)=>res.json(await service.productionRows('part-revisions',req.query,req.params.id))),
  // K-116: revizyon / rota / reçete.
  createRevision:asyncHandler(async(req,res)=>send(res,await engineering.createRevision(context(req),req.body))),
  updateRevision:asyncHandler(async(req,res)=>send(res,await engineering.updateRevision(context(req),req.params.id,req.body))),
  releaseRevision:asyncHandler(async(req,res)=>send(res,await engineering.releaseRevision(context(req),req.params.id,req.body))),
  obsoleteRevision:asyncHandler(async(req,res)=>send(res,await engineering.obsoleteRevision(context(req),req.params.id,req.body))),
  listRoutings:asyncHandler(async(req,res)=>res.json(await engineering.listRoutings(req.query))),
  getRouting:asyncHandler(async(req,res)=>res.json(await engineering.routing(req.params.id))),
  createRouting:asyncHandler(async(req,res)=>send(res,await engineering.createRouting(context(req),req.body))),
  updateRouting:asyncHandler(async(req,res)=>send(res,await engineering.updateRouting(context(req),req.params.id,req.body))),
  listBoms:asyncHandler(async(req,res)=>res.json(await engineering.listBoms(req.query))),
  getBom:asyncHandler(async(req,res)=>res.json(await engineering.bom(req.params.id))),
  createBom:asyncHandler(async(req,res)=>send(res,await engineering.createBom(context(req),req.body))),
  updateBom:asyncHandler(async(req,res)=>send(res,await engineering.updateBom(context(req),req.params.id,req.body))),
  materialRequirements:asyncHandler(async(req,res)=>res.json(await engineering.requirements(req.params.id))),
  listOperations:asyncHandler(async(req,res)=>res.json(await service.productionRows('operations',req.query,req.params.id))),
  orderHistory:asyncHandler(async(req,res)=>res.json(await service.orderHistory(req.params.id,req.query))),
  getPart:asyncHandler(async(req,res)=>res.json(await service.getPart(req.params.id,req.query))),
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
