import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { Sequelize,Op } from 'sequelize';
import dotenv from 'dotenv';
import settings from '../../config/values.cjs';
import { initModels } from '../../src/models/index.js';
import { createApp } from '../../src/app.js';
import { buildAuthRouter,bootstrapAdmin } from '../../src/modules/auth/index.js';
import { hashPassword } from '../../src/modules/auth/password.js';
const backend=fileURLToPath(new URL('../../',import.meta.url));dotenv.config({path:backend+'.env'});
const url=process.env.TEST_DATABASE_URL;
if(!url||!decodeURIComponent(new URL(url).pathname).endsWith('_test')||process.env.ALLOW_TEST_DB_WRITES!=='1'||process.env.NODE_ENV==='production')
 throw new Error('Ayrı *_test DB ve ALLOW_TEST_DB_WRITES=1 gerekli.');
if(url===process.env.DATABASE_URL||url===process.env.MIGRATION_DATABASE_URL)throw new Error('Uygulama DB üzerinde test yasak.');
function migrate(){
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['node_modules/sequelize-cli/lib/sequelize','db:migrate'],{cwd:backend,
   env:{...process.env,NODE_ENV:'test',DATABASE_URL:'',MIGRATION_DATABASE_URL:''},stdio:'ignore'});
  child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('Test migration başarısız.')));
 });
}
test('Six authentication features: SQL and HTTP integration',async t=>{
 await migrate();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:1,min:0}});
 const models=initModels(db);let server;
 const suffix=randomUUID().slice(0,8),email='admin-'+suffix+'@example.test',password='Integration-test-password-2026!';
 const createdUsers=[];const createdRoles=[];const createdPermissions=[];
 t.after(async()=>{
  if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});
  try {
  if(createdUsers.length){
   await models.Session.destroy({where:{user_id:{[Op.in]:createdUsers}}});
   await models.UserRole.destroy({where:{user_id:{[Op.in]:createdUsers}}});
  }
  if(createdRoles.length){
   await models.RolePermission.destroy({where:{role_id:{[Op.in]:createdRoles}}});
   await models.Role.destroy({where:{id:{[Op.in]:createdRoles}}});
  }
  if(createdPermissions.length)await models.Permission.destroy({where:{id:{[Op.in]:createdPermissions}}});
  if(createdUsers.length)await models.User.destroy({where:{id:{[Op.in]:createdUsers}}});
  } finally {await db.close();}
 });
 assert.equal(await models.User.count(),0,'Yalnız boş test kullanıcı tabloları kullanılabilir.');
 assert.equal(await models.Role.count(),0,'Boş test rol tablosu gerekli.');
 assert.equal(await models.Permission.count(),0,'Boş test izin tablosu gerekli.');
 let admin;
 await t.test('First admin creates account, role and permission atomically; second call refused',async()=>{
  admin=await bootstrapAdmin(db,models,{email,fullName:'Test yönetici',password});
  createdUsers.push(admin.id);
  createdRoles.push(...(await models.Role.findAll()).map(x=>x.id));
  createdPermissions.push(...(await models.Permission.findAll()).map(x=>x.id));
  await assert.rejects(bootstrapAdmin(db,models,{email:'another@example.test',fullName:'Another',password}),/zaten var/);
  assert.equal(await models.User.count(),1);
  assert.equal(await models.UserRole.count(),1);
 });
 const origin='http://localhost:5173';
 const authRouter=buildAuthRouter({db,models,secret:'integration-secret-'.repeat(4),origins:[origin]});
 const app=createApp({authRouter});
 server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));

 const base='http://127.0.0.1:'+server.address().port+'/api/v1/auth';
 async function request(path,{method='GET',body,cookie,headers={}}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...headers},body:body?JSON.stringify(body):undefined});
  const data=res.status===204?null:await res.json();return {res,data,cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 let adminCookie;
 await t.test('Login returns no secret/token in JSON and reload restores authenticated account',async()=>{
  const result=await request('/login',{method:'POST',body:{email,password}});
  assert.equal(result.res.status,200);assert.ok(result.cookie);
  assert.match(result.res.headers.get('set-cookie'),/HttpOnly/);
  assert.match(result.res.headers.get('set-cookie'),/SameSite=Lax/);
  assert.ok(!JSON.stringify(result.data).includes('token'));
  assert.ok(!JSON.stringify(result.data).includes('hash'));
  adminCookie=result.cookie;
  const me=await request('/me',{cookie:adminCookie});
  assert.equal(me.res.status,200);assert.equal(me.data.user.email,email);
  assert.deepEqual(me.data.user.permissions,['system.permissions.read']);
  const row=await models.Session.unscoped().findOne({where:{user_id:admin.id}});
  assert.match(row.token_hash,/^[a-f0-9]{64}$/);assert.notEqual(row.token_hash,adminCookie.split('=')[1]);
 });
 await t.test('Wrong password, unknown account and inactive account use same generic response',async()=>{
  const wrong=await request('/login',{method:'POST',body:{email,password:'wrong'}});
  const missing=await request('/login',{method:'POST',body:{email:'unknown-'+suffix+'@example.test',password}});
  await models.User.update({active:false},{where:{id:admin.id}});
  const inactive=await request('/login',{method:'POST',body:{email,password}});
  const existing=await request('/me',{cookie:adminCookie});
  await models.User.update({active:true},{where:{id:admin.id}});
  for(const result of [wrong,missing,inactive]){assert.equal(result.res.status,401);assert.equal(result.data.error,'INVALID_CREDENTIALS');}
  assert.equal(existing.res.status,401);
 });
 await t.test('Mutations reject missing origin/header and untrusted origin; no session is issued',async()=>{
  for(const headers of [{Origin:'https://evil.test'},{Origin:''},{'X-ERP-Request':''}]){
   const result=await request('/login',{method:'POST',body:{email,password},headers});
   assert.equal(result.res.status,403);assert.equal(result.data.error,'CSRF_REJECTED');assert.equal(result.cookie,undefined);
  }
 });
 await t.test('Permission enforcement uses current assignments; administrator name has no bypass',async()=>{
  assert.equal((await request('/permissions')).res.status,401);
  assert.equal((await request('/permissions',{cookie:adminCookie})).res.status,200);
  const link=await models.RolePermission.findOne();const roleId=link.role_id,permissionId=link.permission_id;
  await link.destroy();
  assert.equal((await request('/permissions',{cookie:adminCookie})).res.status,403);
  await models.RolePermission.create({role_id:roleId,permission_id:permissionId});
  assert.equal((await request('/permissions',{cookie:adminCookie})).res.status,200);
  const user=await models.User.create({email:'operator-'+suffix+'@example.test',full_name:'Operatör',password_hash:await hashPassword(password)});
  createdUsers.push(user.id);
  const login=await request('/login',{method:'POST',body:{email:user.email,password}});
  assert.equal((await request('/permissions',{cookie:login.cookie})).res.status,403);
 });
 await t.test('Permission version, absolute expiry and idle expiry invalidate sessions',async()=>{
  await models.User.increment('permission_version',{where:{id:admin.id}});
  assert.equal((await request('/me',{cookie:adminCookie})).res.status,401);
  let login=await request('/login',{method:'POST',body:{email,password}});
  await db.query("UPDATE system.sessions SET created_at=now()-interval '10 hours',expires_at=now()-interval '1 hour' WHERE user_id=:id",{replacements:{id:admin.id}});
  assert.equal((await request('/me',{cookie:login.cookie})).res.status,401);
  login=await request('/login',{method:'POST',body:{email,password}});
  await db.query("UPDATE system.sessions SET last_seen_at=now()-interval '31 minutes' WHERE user_id=:id",{replacements:{id:admin.id}});
  assert.equal((await request('/me',{cookie:login.cookie})).res.status,401);
 });
 await t.test('Re-login rotates session and logout revokes DB access; repeat logout is safe',async()=>{
  const first=await request('/login',{method:'POST',body:{email,password}});
  const second=await request('/login',{method:'POST',body:{email,password},cookie:first.cookie});
  assert.notEqual(first.cookie,second.cookie);
  assert.equal((await request('/me',{cookie:first.cookie})).res.status,401);
  assert.equal((await request('/me',{cookie:second.cookie})).res.status,200);
  const logout=await request('/logout',{method:'POST',cookie:second.cookie});
  assert.equal(logout.res.status,204);
  assert.equal((await request('/me',{cookie:second.cookie})).res.status,401);
  assert.equal((await request('/logout',{method:'POST',cookie:second.cookie})).res.status,204);
 });
 await t.test('DB backed account throttle denies eleventh attempt',async()=>{
  const target='throttle-'+suffix+'@example.test';
  for(let i=0;i<10;i++)assert.equal((await request('/login',{method:'POST',body:{email:target,password:'bad'}})).res.status,401);
  const blocked=await request('/login',{method:'POST',body:{email:target,password:'bad'}});
  assert.equal(blocked.res.status,429);assert.equal(blocked.res.headers.get('retry-after'),'900');
 });
});
