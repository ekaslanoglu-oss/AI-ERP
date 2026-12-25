// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Depo uçlarının işleyicileri.
export function createStockController(stock,instruments,semiFinished,finishedGoods) {
 const read=name=>asyncHandler(async(req,res)=>res.json(await finishedGoods[name](req.query)));
 const create=name=>asyncHandler(async(req,res)=>send(res,await finishedGoods[name](context(req),req.body)));
 const act=name=>asyncHandler(async(req,res)=>send(res,await finishedGoods[name](context(req),req.params.id,req.body)));
 return {
  // Bitmiş ürün deposu (K-132).
  finished:{list:read('list'),surplus:read('surplus'),requests:read('requests'),store:create('store'),request:create('request'),cancel:act('cancel'),withdraw:act('withdraw'),decide:act('decide')},
  toolList:type=>asyncHandler(async(req,res)=>res.json(await stock.tools.list(type,req.query))),
  toolDetail:type=>asyncHandler(async(req,res)=>res.json(await stock.tools.detail(type,req.params.id))),
  toolCommand:(type,action)=>asyncHandler(async(req,res)=>{
   if(type==='calibrations'){
    const {instrument_id,...body}=req.body??{};
    return send(res,await instruments.calibrate(context(req),instrument_id,body));
   }
   send(res,await stock.tools.execute(type,action,req.params.id,req.body,context(req)));
  }),
  documentList:type=>asyncHandler(async(req,res)=>res.json(await stock.documents.list(type,req.query))),
  documentDetail:type=>asyncHandler(async(req,res)=>res.json(await stock.documents.detail(type,req.params.id))),
  documentCommand:(type,action)=>asyncHandler(async(req,res)=>send(res,await stock.documents.execute(type,action,req.params.id,req.body,context(req)))),
  // Yarı mamul depo (K-088).
  listSemiFinished:asyncHandler(async(req,res)=>res.json(await semiFinished.list(req.query))),
  storeSemiFinished:asyncHandler(async(req,res)=>send(res,await semiFinished.store(context(req),req.params.receiptId,req.body))),
  issueSemiFinished:asyncHandler(async(req,res)=>send(res,await semiFinished.issue(context(req),req.params.id,req.body))),
  listInstruments:asyncHandler(async(req,res)=>res.json(await instruments.list(req.query))),
  getInstrument:asyncHandler(async(req,res)=>res.json(await instruments.detail(req.params.id))),
  createInstrument:asyncHandler(async(req,res)=>send(res,await instruments.create(context(req),req.body))),
  updateInstrument:asyncHandler(async(req,res)=>send(res,await instruments.update(context(req),req.params.id,req.body))),
  calibrateInstrument:asyncHandler(async(req,res)=>send(res,await instruments.calibrate(context(req),req.params.id,req.body))),
  listItems:asyncHandler(async(req,res)=>res.json(await stock.items(req.query))),
  getItem:asyncHandler(async(req,res)=>res.json(await stock.itemDetail(req.params.id))),
  itemCodePreview:asyncHandler(async(req,res)=>res.json(await stock.itemCodePreview(req.query))),
  createItem:asyncHandler(async(req,res)=>send(res,await stock.createItem(context(req),req.body))),
  updateItem:asyncHandler(async(req,res)=>send(res,await stock.updateItem(context(req),req.params.id,req.body))),
  listLocations:asyncHandler(async(req,res)=>res.json(await stock.locations(req.query))),
  getLocation:asyncHandler(async(req,res)=>res.json(await stock.locationDetail(req.params.id))),
  createLocation:asyncHandler(async(req,res)=>send(res,await stock.createLocation(context(req),req.body))),
  updateLocation:asyncHandler(async(req,res)=>send(res,await stock.updateLocation(context(req),req.params.id,req.body))),
  listLots:asyncHandler(async(req,res)=>res.json(await stock.lots(req.query))),
  getLot:asyncHandler(async(req,res)=>res.json(await stock.lotDetail(req.params.id))),
  receiveLot:asyncHandler(async(req,res)=>send(res,await stock.receive(context(req),req.body))),
  decideLot:asyncHandler(async(req,res)=>send(res,await stock.decide(context(req),req.params.id,req.body))),
  adjustLot:asyncHandler(async(req,res)=>send(res,await stock.adjust(context(req),req.params.id,req.body))),
  listRequests:asyncHandler(async(req,res)=>res.json(await stock.requests(req.query))),
  createRequest:asyncHandler(async(req,res)=>send(res,await stock.createRequest(context(req),req.body))),
  toPurchasing:asyncHandler(async(req,res)=>send(res,await stock.toPurchasing(context(req),req.params.id))),
  cancelRequest:asyncHandler(async(req,res)=>send(res,await stock.cancelRequest(context(req),req.params.id,req.body))),
  listReservations:asyncHandler(async(req,res)=>res.json(await stock.reservations(req.query))),
  workOrderMaterials:asyncHandler(async(req,res)=>res.json(await stock.workOrderMaterials(req.params.id))),
  reserve:asyncHandler(async(req,res)=>send(res,await stock.reserve(context(req),req.body))),
  releaseReservation:asyncHandler(async(req,res)=>send(res,await stock.releaseReservation(context(req),req.params.id,req.body))),
  issue:asyncHandler(async(req,res)=>send(res,await stock.issue(context(req),req.params.id,req.body))),
  returnIssue:asyncHandler(async(req,res)=>send(res,await stock.returnIssue(context(req),req.params.id,req.body))),
  listMovements:asyncHandler(async(req,res)=>res.json(await stock.movements(req.query))),
  ledger:asyncHandler(async(req,res)=>res.json(await stock.ledger(req.query))),
  receivers:asyncHandler(async(req,res)=>res.json(await stock.receivers())),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / controller. req/res dönüşümü; iş kuralları stock.js'te.
 */
