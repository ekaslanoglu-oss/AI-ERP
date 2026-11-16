// İstemcinin gönderdiği tekrar koruması başlığının adı.
import { IDEMPOTENCY_HEADER } from '../../core/idempotency/execute.js';
// Async route fonksiyonlarındaki hataları Express hata işleyicisine iletir.
const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
// Komut bağlamı: işlemi yapan oturum, istek kimliği ve tekrar anahtarı.
const context=req=>({actor:req.auth,requestId:req.requestId,idempotencyKey:req.get(IDEMPOTENCY_HEADER)});
// Komut sonucunu yazar; tekrar edilen istekte bunu başlıkla belirtir.
function send(res,result) {
 // Saklanan yanıt döndüyse istemci bilir (iş tekrar yapılmadı).
 if(result.replayed) res.set('Idempotency-Replayed','true');
 // İlk yanıtın kodu ve gövdesi.
 res.status(result.status).json(result.body);
// send sonu.
}
// HTTP isteklerini servis çağrılarına çeviren controller fonksiyonlarını üretir.
export function createUsersController(service) {
 // Route'lara bağlanacak fonksiyonlar.
 return {
  // GET /users.
  listUsers:asyncHandler(async(req,res)=>res.json(await service.listUsers(req.query))),
  // GET /users/:id.
  getUser:asyncHandler(async(req,res)=>res.json(await service.getUser(req.params.id))),
  // POST /users.
  createUser:asyncHandler(async(req,res)=>send(res,await service.createUser(context(req),req.body))),
  // POST /users/:id/actions/update.
  updateUser:asyncHandler(async(req,res)=>send(res,await service.updateUser(context(req),req.params.id,req.body))),
  // POST /users/:id/actions/deactivate.
  deactivateUser:asyncHandler(async(req,res)=>send(res,await service.deactivateUser(context(req),req.params.id,req.body))),
  // POST /users/:id/actions/reactivate.
  reactivateUser:asyncHandler(async(req,res)=>send(res,await service.reactivateUser(context(req),req.params.id,req.body))),
  // POST /users/:id/actions/reset-password.
  resetPassword:asyncHandler(async(req,res)=>send(res,await service.resetPassword(context(req),req.params.id,req.body))),
  // GET /roles.
  listRoles:asyncHandler(async(req,res)=>res.json(await service.listRoles(req.query))),
  // GET /roles/:id.
  getRole:asyncHandler(async(req,res)=>res.json(await service.getRole(req.params.id))),
  // POST /roles.
  createRole:asyncHandler(async(req,res)=>send(res,await service.createRole(context(req),req.body))),
  // POST /roles/:id/actions/update.
  updateRole:asyncHandler(async(req,res)=>send(res,await service.updateRole(context(req),req.params.id,req.body))),
  // POST /roles/:id/actions/delete.
  deleteRole:asyncHandler(async(req,res)=>send(res,await service.deleteRole(context(req),req.params.id,req.body))),
  // POST /roles/:id/actions/assign-permissions.
  assignPermissions:asyncHandler(async(req,res)=>send(res,await service.assignPermissions(context(req),req.params.id,req.body))),
  // GET /permissions.
  listPermissions:asyncHandler(async(req,res)=>res.json(await service.listPermissions(req.query))),
  // GET /permissions/:id.
  getPermission:asyncHandler(async(req,res)=>res.json(await service.getPermission(req.params.id))),
 // Controller nesnesi sonu.
 };
// createUsersController sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / controller (HTTP ↔ servis çevirisi). İş kuralı içermez.
 * Komutlar servise {actor: req.auth, requestId, idempotencyKey} bağlamıyla gider; sonuç {replayed, status, body} olarak döner.
 * Aynı Idempotency-Key ile tekrar edilen komutta ilk yanıt aynen döner ve 'Idempotency-Replayed: true' başlığı eklenir.
 * Yanıt gövdesi servis içinde presenter'dan geçmiştir; controller ham DB satırı döndürmez.
 */
