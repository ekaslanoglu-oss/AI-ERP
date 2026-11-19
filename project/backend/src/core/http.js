// İstemcinin gönderdiği tekrar koruması başlığının adı.
import { IDEMPOTENCY_HEADER } from './idempotency/execute.js';
// Async route fonksiyonlarındaki hataları Express hata işleyicisine iletir (Express 4 async hatayı kendisi yakalamaz).
export const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// Komut bağlamı: işlemi yapan oturum (req.auth), istek kimliği, Idempotency-Key ve istemci IP'si (imzalı proxy'de Netlify başlığından).
export const commandContext=req=>({actor:req.auth,requestId:req.requestId,idempotencyKey:req.get(IDEMPOTENCY_HEADER),clientIp:req.clientIp??req.ip});
// Komut sonucunu ({replayed, status, body}) yazar; tekrar edilen istekte 'Idempotency-Replayed: true' başlığı eklenir.
export function sendCommand(res,result) {
 // Tekrar edilen istek.
 if(result.replayed) res.set('Idempotency-Replayed','true');
 // Durum ve gövde.
 res.status(result.status).json(result.body);
// sendCommand sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / HTTP yardımcıları. Bütün modül controller'ları ve tanım listesi route'ları aynı üç yardımcıyı kullanır
 * (önceden her controller kendi kopyasını tutuyordu): async hata iletimi, komut bağlamı ve komut yanıtının yazılması.
 */
