import { createHash, createHmac, randomBytes } from 'node:crypto';
import { verifyPassword } from './password.js';
import { loginInput } from './schemas.js';
import { AuthError } from './errors.js';
export const tokenHash=token=>createHash('sha256').update(token).digest('hex');
export function createAuthService(repository,secret) {
 const subjectHash=value=>createHmac('sha256',secret).update(value).digest('hex');
 return {
  async login(body,ip,oldToken) {
   const {email,password}=loginInput(body);
   const subject=subjectHash('email:'+email), address=subjectHash('ip:'+ip);
   if(!await repository.reserveAttempt(subject,address)) throw new AuthError(429,'TOO_MANY_ATTEMPTS');
   const result=await repository.transaction(async transaction=>{
    const user=await repository.findUser(email,transaction);
    const valid=await verifyPassword(password,user?.password_hash);
    if(!valid || !user?.active || (user.locked_until && user.locked_until>new Date())) {
     await repository.recordOutcome(subject,address,'failure',transaction);
     return null; // Hata transaction dışından atılır: deneme kaydı korunur.
    }
    const token=randomBytes(32).toString('hex');
    if(oldToken) await repository.revoke(tokenHash(oldToken),transaction);
    await repository.createSession(user,tokenHash(token),transaction);
    await repository.recordOutcome(subject,address,'success',transaction);
    const access=await repository.access(user.id,transaction);
    return {token,user:{id:user.id,email:user.email,full_name:user.full_name,...access}};
   });
   if(!result) throw new AuthError(401,'INVALID_CREDENTIALS');
   return result;
  },
  async authenticate(token) {
   if(!token || !/^[a-f0-9]{64}$/.test(token)) throw new AuthError(401,'SESSION_REQUIRED');
   return repository.transaction(async transaction=>{
    const user=await repository.current(tokenHash(token),transaction);
    if(!user) throw new AuthError(401,'SESSION_EXPIRED');
    return {...user,...await repository.access(user.id,transaction)};
   });
  },
  async logout(token) {
   if(token && /^[a-f0-9]{64}$/.test(token)) await repository.transaction(t=>repository.revoke(tokenHash(token),t));
  },
  permissionCatalog:()=>repository.transaction(t=>repository.permissionCatalog(t)),
 };
}
