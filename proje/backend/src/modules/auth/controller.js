import { presentUser } from './presenter.js';
export const asyncHandler=work=>(req,res,next)=>Promise.resolve(work(req,res,next)).catch(next);
export function cookieOptions(production,crossSite=false) {
 return {httpOnly:true,secure:production,sameSite:crossSite?'none':'lax',path:'/'};
}
export function readToken(req,name) {
 const pieces=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
 if(pieces.length!==1) return null;
 const token=pieces[0].slice(name.length+1);
 return /^[a-f0-9]{64}$/.test(token)?token:null;
}
export function createAuthController(service,{production,crossSite}) {
 const name=production?'__Host-erp_session':'erp_session';
 const options=cookieOptions(production,crossSite);
 return {
  login:asyncHandler(async(req,res)=>{
   const result=await service.login(req.body,req.ip,readToken(req,name));
   res.cookie(name,result.token,{...options,maxAge:8*60*60*1000});
   res.json({user:presentUser(result.user)});
  }),
  logout:asyncHandler(async(req,res)=>{
   await service.logout(readToken(req,name));
   res.clearCookie(name,options); res.status(204).end();
  }),
  authenticate:asyncHandler(async(req,_res,next)=>{
   req.auth=await service.authenticate(readToken(req,name)); next();
  }),
  me:(req,res)=>res.json({user:presentUser(req.auth)}),
  permissions:asyncHandler(async(_req,res)=>res.json({permissions:await service.permissionCatalog()})),
 };
}
