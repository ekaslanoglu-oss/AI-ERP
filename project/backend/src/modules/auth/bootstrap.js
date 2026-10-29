import { hashPassword } from './password.js';
import { emailValue } from './schemas.js';
export async function bootstrapAdmin(db,models,{email,fullName,password}) {
 email=emailValue(email);
 if(typeof fullName!=='string'||!fullName.trim()||fullName.length>120) throw new Error('Ad soyad 1–120 karakter olmalı.');
 const passwordHash=await hashPassword(password);
 return db.transaction(async transaction=>{
  await db.query("SELECT pg_advisory_xact_lock(741930021)",{transaction});
  if(await models.User.count({transaction})) throw new Error('İlk kullanıcı zaten var; ilk yönetici kurulumu tekrar çalıştırılamaz.');
  const user=await models.User.create({email,full_name:fullName.trim(),password_hash:passwordHash},{transaction});
  const [role]=await models.Role.findOrCreate({where:{code:'system_admin'},defaults:{name:'Sistem yöneticisi',active:true},transaction});
  if(!role.active) throw new Error('Mevcut yönetici rolü pasif; kurulum iptal edildi.');
  const [permission]=await models.Permission.findOrCreate({where:{code:'system.permissions.read'},defaults:{description:'Yetki kataloğunu görüntüleme'},transaction});
  await models.RolePermission.findOrCreate({where:{role_id:role.id,permission_id:permission.id},transaction});
  await models.UserRole.create({user_id:user.id,role_id:role.id},{transaction});
  return {id:user.id,email:user.email};
 });
}
