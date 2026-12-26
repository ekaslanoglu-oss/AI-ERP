// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Endpoint izin kodları.
import { USERS_PERMISSIONS as P,STAFF_PERMISSIONS as S } from './policies.js';
// Tanım listesi bağlayıcı ve ortak HTTP yardımcıları (komut bağlamı, yanıt).
import { mountDefinition } from '../../core/definitions.js';
import { asyncHandler,commandContext,sendCommand } from '../../core/http.js';
// /api/v1/users altındaki route'ları kurar; CSRF, oturum ve izin ara katmanları dışarıdan (auth modülünden) gelir.
export function createUsersRouter(controller,{guard,authenticate,requirePermission},staff=null) {
 // Yeni route grubu.
 const router=Router();
 // Kullanıcı ve yetki verisi tarayıcı veya proxy tarafından önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // Önce CSRF başlık/köken kontrolü, sonra oturum doğrulaması.
 router.use(guard,authenticate);
 // Kullanıcılar: liste ve ayrıntı.
 router.get('/users',requirePermission(P.usersRead),controller.listUsers);
 router.get('/users/:id',requirePermission(P.usersRead),controller.getUser);
 // Kullanıcı oluşturma.
 router.post('/users',requirePermission(P.usersCreate),controller.createUser);
 // Kullanıcı komutları.
 router.post('/users/:id/actions/update',requirePermission(P.usersUpdate),controller.updateUser);
 router.post('/users/:id/actions/deactivate',requirePermission(P.usersDeactivate),controller.deactivateUser);
 // Yeniden etkinleştirme, pasife alma ile aynı yetkidir.
 router.post('/users/:id/actions/reactivate',requirePermission(P.usersDeactivate),controller.reactivateUser);
 router.post('/users/:id/actions/reset-password',requirePermission(P.usersResetPassword),controller.resetPassword);
 // Roller: liste, ayrıntı, oluşturma ve komutlar.
 router.get('/roles',requirePermission(P.rolesRead),controller.listRoles);
 router.get('/roles/:id',requirePermission(P.rolesRead),controller.getRole);
 router.post('/roles',requirePermission(P.rolesCreate),controller.createRole);
 router.post('/roles/:id/actions/update',requirePermission(P.rolesUpdate),controller.updateRole);
 // Rol silme (K-057): yalnız kullanıcıya atanmamış rol; rol düzenleme izniyle.
 router.post('/roles/:id/actions/delete',requirePermission(P.rolesUpdate),controller.deleteRole);
 router.post('/roles/:id/actions/assign-permissions',requirePermission(P.rolesAssignPermissions),controller.assignPermissions);
 // İzin kataloğu (salt okuma).
 router.get('/permissions',requirePermission(P.permissionsRead),controller.listPermissions);
 router.get('/permissions/:id',requirePermission(P.permissionsRead),controller.getPermission);
 // Personel ve görevler (Adım 10).
 if(staff) {
  const options={requirePermission};
  mountDefinition(router,'/staff',staff.staff,{read:S.staffRead,update:S.staffUpdate},options);
  mountDefinition(router,'/job-titles',staff.jobTitles,{read:S.staffRead,update:S.staffUpdate},options);
  // Atölye PIN'i (Adım 11): geçici PIN verme ve kilit açma.
  router.post('/staff/:id/actions/set-pin',requirePermission(S.staffPin),asyncHandler(async(req,res)=>sendCommand(res,await staff.pins.set(commandContext(req),req.params.id,req.body))));
  router.post('/staff/:id/actions/unlock-pin',requirePermission(S.staffPin),asyncHandler(async(req,res)=>sendCommand(res,await staff.pins.unlock(commandContext(req),req.params.id,req.body))));
 }
 // Personel yetkinlikleri (K-117): kayıt ve süre takibi; atölyede yalnız uyarı.
 if(staff?.skills) {
  const skills=staff.skills;
  router.get('/skills',requirePermission(S.skillsRead),asyncHandler(async(req,res)=>res.json(await skills.list(req.query))));
  router.get('/skills/:id',requirePermission(S.skillsRead),asyncHandler(async(req,res)=>res.json(await skills.detail(req.params.id))));
  router.post('/skills',requirePermission(S.skillsManage),asyncHandler(async(req,res)=>sendCommand(res,await skills.create(commandContext(req),req.body))));
  router.post('/skills/:id/actions/update',requirePermission(S.skillsManage),asyncHandler(async(req,res)=>sendCommand(res,await skills.update(commandContext(req),req.params.id,req.body))));
  router.post('/skills/:id/actions/revoke',requirePermission(S.skillsManage),asyncHandler(async(req,res)=>sendCommand(res,await skills.revoke(commandContext(req),req.params.id,req.body))));
 } else router.use('/skills',(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 // Eğitim kayıtları (K-140). Değerlendirmeyi eğitimin sorumlusu da yapabilir (okuma izniyle; servis denetler).
 if(staff?.trainings) {
  const x=staff.trainings, read=requirePermission(S.trainingsRead), manage=requirePermission(S.trainingsManage);
  const send=work=>asyncHandler(async(req,res)=>sendCommand(res,await work(commandContext(req),req)));
  router.get('/trainings',read,asyncHandler(async(req,res)=>res.json(await x.list(req.query))));
  router.get('/trainings/options',read,asyncHandler(async(_req,res)=>res.json(await x.options())));
  router.get('/trainings/people',read,asyncHandler(async(req,res)=>res.json(await x.people(req.query))));
  router.get('/trainings/:id',read,asyncHandler(async(req,res)=>res.json(await x.detail(commandContext(req).actor,req.params.id))));
  router.post('/trainings/topics',manage,send((context,req)=>x.createTopic(context,req.body)));
  router.post('/trainings/topics/:id/actions/update',manage,send((context,req)=>x.updateTopic(context,req.params.id,req.body)));
  router.post('/trainings',manage,send((context,req)=>x.create(context,req.body)));
  for(const action of ['update','complete','documents','reopen','cancel']) router.post('/trainings/:id/actions/'+action,manage,send((context,req)=>x[action](context,req.params.id,req.body)));
  router.post('/trainings/:id/actions/evaluate',read,send((context,req)=>x.evaluate(context,req.params.id,req.body)));
 }
 // Diğer her yöntem ve adres 404 (ör. DELETE yok: kullanıcı/rol silinmez, pasife alınır).
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 // Hazır route grubu.
 return router;
// createUsersRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / route tanımları (HTTP yüzeyi). app.js bunu /api/v1/users altına bağlar.
 * Sıra: no-store → CSRF (X-ERP-Request + Origin) → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici.
 * Komutlar contract.json'daki "POST .../actions/<eylem>" biçimindedir ve Idempotency-Key başlığı ister.
 * DELETE ucu yoktur: kullanıcı ve roller denetim izine FK ile bağlıdır; silinmez, pasife alınır.
 * /skills: personel yetkinlikleri (K-117). /trainings: eğitim kayıtları (K-140).
 * Ara katmanlar auth modülünden enjekte edilir; böylece testlerde sahteleriyle kurulabilir.
 */
