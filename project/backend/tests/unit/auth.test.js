import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword,verifyPassword } from '../../src/modules/auth/password.js';
import { cookieOptions,readToken } from '../../src/modules/auth/controller.js';
import { requirePermission } from '../../src/modules/auth/policies.js';
import { loginInput } from '../../src/modules/auth/schemas.js';
import settings from '../../config/values.cjs';

test('Password hashes use random salt and verify exact input',async()=>{
 const password='Örnek uzun parola 2026!';
 const hash=await hashPassword(password);
 assert.notEqual(hash,await hashPassword(password));
 assert.ok(!hash.includes(password));
 assert.equal(await verifyPassword(password,hash),true);
 assert.equal(await verifyPassword(password+'x',hash),false);
 assert.equal(await verifyPassword(password,'broken'),false);
 await assert.rejects(hashPassword('short'));
});
test('Secure host cookies and duplicate cookie rejection',()=>{
 assert.deepEqual(cookieOptions(true),{httpOnly:true,secure:true,sameSite:'lax',path:'/'});
 assert.equal(cookieOptions(true,true).sameSite,'none');
 const token='a'.repeat(64);
 assert.equal(readToken({headers:{cookie:'erp_session='+token}},'erp_session'),token);
 assert.equal(readToken({headers:{cookie:'erp_session='+token+'; erp_session='+token}},'erp_session'),null);
 assert.equal(readToken({headers:{cookie:'erp_session=bad'}},'erp_session'),null);
});
test('Policy denies anonymous/missing permission and does not bypass administrator role',()=>{
 for(const req of [{},{auth:{roles:['system_admin'],permissions:[]}}]){
  let error;requirePermission('system.permissions.read')(req,{},e=>{error=e;});assert.ok([401,403].includes(error.status));
 }
 let error='not-called';
 requirePermission('system.permissions.read')({auth:{permissions:['system.permissions.read']}},{},e=>{error=e;});assert.equal(error,undefined);
});
test('Login payload rejects extra privilege fields and normalizes email',()=>{
 assert.deepEqual(loginInput({email:' ADMIN@EXAMPLE.TEST ',password:'p'}),{email:'admin@example.test',password:'p'});
 for(const value of [null,[],{email:'a@b.test',password:'p',role:'admin'},{email:'a@b.test',password:{}}])
  assert.throws(()=>loginInput(value));
});
test('Production config requires strong secret, HTTPS and explicit same-site setting',()=>{
 const base={NODE_ENV:'production',DATABASE_URL:'postgres://example@localhost/demo',CLIENT_URL:'https://app.example.test'};
 assert.throws(()=>settings.readEnvironment(base));
 assert.throws(()=>settings.readEnvironment({...base,AUTH_SECRET:'short'}));
 assert.throws(()=>settings.readEnvironment({...base,AUTH_SECRET:'s'.repeat(64),CLIENT_URL:'http://example.test'}));
 assert.throws(()=>settings.readEnvironment({SESSION_SAME_SITE:'none'}));
 assert.equal(settings.readEnvironment({...base,AUTH_SECRET:'s'.repeat(64)}).sessionSameSite,'lax');
});
