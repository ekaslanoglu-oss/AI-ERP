// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext,sendCommand } from '../../core/http.js';
// Cari uçlarının controller fonksiyonları.
export function createAccountingController(service) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // GET /parties ve /parties/:id.
  listParties:asyncHandler(async(req,res)=>res.json(await service.listParties(req.query))),
  getParty:asyncHandler(async(req,res)=>res.json(await service.getParty({actor:req.auth},req.params.id))),
  // POST /parties ve /parties/:id/actions/update.
  createParty:asyncHandler(async(req,res)=>sendCommand(res,await service.createParty(commandContext(req),req.body))),
  updateParty:asyncHandler(async(req,res)=>sendCommand(res,await service.updateParty(commandContext(req),req.params.id,req.body))),
 // Controller sonu.
 };
// createAccountingController sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / controller (HTTP ↔ servis). İş kuralı içermez. Komut bağlamı {actor, requestId, idempotencyKey};
 * tekrar edilen komutta 'Idempotency-Replayed: true'.
 */
