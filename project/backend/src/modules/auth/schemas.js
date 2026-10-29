import { AuthError } from './errors.js';
export function emailValue(value) {
 if(typeof value!=='string') throw new AuthError(400,'INVALID_INPUT');
 const email=value.trim().toLowerCase();
 if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError(400,'INVALID_INPUT');
 return email;
}
export function loginInput(body) {
 if(!body || Array.isArray(body) || typeof body!=='object' || Object.keys(body).some(k=>!['email','password'].includes(k)))
  throw new AuthError(400,'INVALID_INPUT');
 const email=emailValue(body.email);
 if(typeof body.password!=='string' || !body.password.length || body.password.length>512 || Buffer.byteLength(body.password)>512)
  throw new AuthError(400,'INVALID_INPUT');
 return {email,password:body.password};
}
