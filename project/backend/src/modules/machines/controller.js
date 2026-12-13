// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Tezgâh bakımı uçlarının işleyicileri.
export function createMachinesController(maintenance) {
 return {
  machineStatus:asyncHandler(async(req,res)=>res.json(await maintenance.machineStatus(req.query))),
  listPlans:asyncHandler(async(req,res)=>res.json(await maintenance.listPlans(req.query))),
  getPlan:asyncHandler(async(req,res)=>res.json(await maintenance.planDetail(req.params.id))),
  createPlan:asyncHandler(async(req,res)=>send(res,await maintenance.createPlan(context(req),req.body))),
  updatePlan:asyncHandler(async(req,res)=>send(res,await maintenance.updatePlan(context(req),req.params.id,req.body))),
  listOrders:asyncHandler(async(req,res)=>res.json(await maintenance.listOrders(req.query))),
  getOrder:asyncHandler(async(req,res)=>res.json(await maintenance.orderDetail(req.params.id))),
  createOrder:asyncHandler(async(req,res)=>send(res,await maintenance.createOrder(context(req),req.body))),
  startOrder:asyncHandler(async(req,res)=>send(res,await maintenance.start(context(req),req.params.id,req.body))),
  completeOrder:asyncHandler(async(req,res)=>send(res,await maintenance.complete(context(req),req.params.id,req.body))),
  approveOrder:asyncHandler(async(req,res)=>send(res,await maintenance.approve(context(req),req.params.id,req.body))),
  cancelOrder:asyncHandler(async(req,res)=>send(res,await maintenance.cancel(context(req),req.params.id,req.body))),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: machines modülü / controller. req/res dönüşümü; iş kuralları maintenance.js'te.
 */
