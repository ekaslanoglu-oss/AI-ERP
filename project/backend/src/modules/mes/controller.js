// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Tezgâh duruşu ofis uçlarının işleyicileri (Adım 40, K-126). İş kuralları downtime.js'te.
// oee: OEE raporu okuyucusu (Adım 41, K-127).
export function createMesController(downtime,oee) {
 return {
  listDowntime:asyncHandler(async(req,res)=>res.json(await downtime.list(req.query))),
  downtimeOptions:asyncHandler(async(_req,res)=>res.json(await downtime.options())),
  getDowntime:asyncHandler(async(req,res)=>res.json(await downtime.detail(req.params.id))),
  recordDowntime:asyncHandler(async(req,res)=>send(res,await downtime.record(context(req),req.body))),
  correctDowntime:asyncHandler(async(req,res)=>send(res,await downtime.correct(context(req),req.params.id,req.body))),
  oeeReport:asyncHandler(async(req,res)=>res.json(await oee.report(req.query))),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / controller. req/res dönüşümü; iş kuralları downtime.js'te. Diğer mes kaynakları PLANLANDI (uçları 404).
 */
