// Express child -> local parent only. No HTTP listener, secret, shell command,
// arbitrary path, or externally supplied connection string is accepted by this bridge.
import managed from '../../../config/managed-state.cjs';
import control from '../../../config/active-state.cjs';
import {HttpError} from '../../core/http-error.js';
export function supervised(){
 if(!managed.enabled(process.env)||process.env.ERP_MANAGED_CHILD!=='true'||!process.connected||typeof process.send!=='function')return false;
 try{return control.supervisorOwner(process.env)?.token===process.env.ERP_SUPERVISOR_TOKEN;}catch{return false;}
}
export function status(id){
 const connected=supervised();
 if(process.env.ERP_MANAGED_CHILD==='true'&&managed.enabled(process.env)&&!connected)return {managed:true,busy:false,apiReady:false,phase:'needs_operator',matched:false};
 return managed.publicStatus(process.env,id,{online:true,supervised:connected});
}
export function submission(message){
 if(!supervised())throw new HttpError(503,'MANAGED_DISABLED');
 return new Promise((resolve,reject)=>{
  let timer;
  function done(error,value){clearTimeout(timer);process.off('message',onMessage);error?reject(error):resolve(value);}
  function onMessage(m){
   if(m?.type!=='managed-ack'||m.id!==message.id)return;
   if(m.ok===true)done(null,{id:message.id,accepted:true});
   else done(new HttpError(409,'MANAGED_REJECTED'));
  }
  process.on('message',onMessage);
  timer=setTimeout(()=>done(new HttpError(503,'MANAGED_RESULT_UNKNOWN')),10000);
  try{process.send({type:'managed-request',...message},err=>{if(err)done(new HttpError(503,'MANAGED_RESULT_UNKNOWN'));});}catch{done(new HttpError(503,'MANAGED_RESULT_UNKNOWN'));}
 });
}
