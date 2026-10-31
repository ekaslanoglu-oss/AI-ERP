// Yanıt alan filtreleri.
import { presentAuditLog,presentAccessLog } from './presenter.js';
// Async route fonksiyonlarındaki hataları Express hata işleyicisine iletir.
const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// HTTP isteklerini servis çağrılarına çeviren controller fonksiyonlarını üretir.
export function createAuditController(service) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // GET /audit-logs: süzgeçli denetim kayıtları sayfası.
  listAuditLogs:asyncHandler(async(req,res)=>{
   // Sorgu parametreleriyle sayfa okunur.
   const result=await service.listAuditLogs(req.query);
   // Kayıtlar ve sonraki sayfa imleci döner.
   res.json({items:result.items.map(presentAuditLog),next_before_id:result.nextBeforeId});
  // listAuditLogs sonu.
  }),
  // GET /audit-logs/:id: tek denetim kaydı.
  getAuditLog:asyncHandler(async(req,res)=>res.json({item:presentAuditLog(await service.getAuditLog(req.params.id))})),
  // GET /access-logs: süzgeçli okuma kayıtları sayfası.
  listAccessLogs:asyncHandler(async(req,res)=>{
   // Sorgu parametreleriyle sayfa okunur.
   const result=await service.listAccessLogs(req.query);
   // Kayıtlar ve sonraki sayfa imleci döner.
   res.json({items:result.items.map(presentAccessLog),next_before_id:result.nextBeforeId});
  // listAccessLogs sonu.
  }),
  // GET /access-logs/:id: tek okuma kaydı.
  getAccessLog:asyncHandler(async(req,res)=>res.json({item:presentAccessLog(await service.getAccessLog(req.params.id))})),
 // Controller nesnesi sonu.
 };
// createAuditController sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / controller (HTTP ↔ servis çevirisi).
 * Akış: routes → controller → service → repository. Controller iş kuralı içermez; sorgu ve yol parametrelerini servise
 * verir, sonucu presenter'dan geçirip JSON olarak yazar. Liste yanıtı {items, next_before_id}, tek kayıt yanıtı {item}.
 */
