// İstemcinin gönderdiği tekrar koruması başlığının adı.
import { IDEMPOTENCY_HEADER } from '../../core/idempotency/execute.js';
// Async route hatalarını Express hata işleyicisine iletir.
export const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// Komut bağlamı: oturum, istek kimliği, tekrar anahtarı.
export const commandContext=req=>({actor:req.auth,requestId:req.requestId,idempotencyKey:req.get(IDEMPOTENCY_HEADER)});
// Komut sonucunu yazar; tekrar edilen istekte başlıkla belirtir.
export function sendCommand(res,result) {
 // Saklanan yanıt döndüyse.
 if(result.replayed) res.set('Idempotency-Replayed','true');
 // Kod ve gövde.
 res.status(result.status).json(result.body);
// sendCommand sonu.
}
// Cari uçlarının controller fonksiyonları.
export function createAccountingController(service) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // GET /parties ve /parties/:id.
  listParties:asyncHandler(async(req,res)=>res.json(await service.listParties(req.query))),
  getParty:asyncHandler(async(req,res)=>res.json(await service.getParty(req.params.id))),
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
