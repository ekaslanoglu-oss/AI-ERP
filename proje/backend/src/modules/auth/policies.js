import { AuthError } from './errors.js';
export function requirePermission(code) {
 return (req,_res,next)=>{
  if(!req.auth) return next(new AuthError(401,'SESSION_REQUIRED'));
  if(!req.auth.permissions.includes(code)) return next(new AuthError(403,'FORBIDDEN'));
  next();
 };
}
