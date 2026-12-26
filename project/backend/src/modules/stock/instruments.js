// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim yardımcısı.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,onlyQuery } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Tarih doğrulayıcı (stok modülüyle ortak).
import { dateValue } from './stock.js';
import { APP_SETTINGS,readSetting } from '../../core/app-settings.js';
// Uyarı süresi (K-084): son tarihe bu kadar gün kala "yaklaşıyor" (varsayılan; sistem ayarı: calibration_due_days).
export const DUE_SOON_DAYS=APP_SETTINGS.calibration_due_days.default;
export const INSTRUMENT_STATUSES=Object.freeze(['in_use','out_of_service','scrapped']);
const CODE=/^[A-Z0-9][A-Z0-9./_-]{0,29}$/;
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const daysBetween=(from,to)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);
// Kalibrasyon durumu: hizmet dışı / hurda; kalibrasyon yok; son kayıt uygun değil; süresi geçti; yakında doluyor; geçerli.
export function calibrationState(row,today=todayIso(),days=DUE_SOON_DAYS) {
 if(row.status!=='in_use') return row.status;
 if(!row.last_valid_until) return 'none';
 if(row.last_result==='fail') return 'failed';
 const left=daysBetween(today,row.last_valid_until);
 if(left<0) return 'expired';
 return left<=days?'due_soon':'valid';
}
const text=(value,max,code)=>optionalText(value,max,code);
export function instrumentInput(body,{update=false}={}) {
 plainBody(body,[...(update?['version','status']:['code']),'name','kind','serial_no','brand_model','measuring_range','resolution','location','interval_months','notes']);
 const input={name:requiredText(body.name,120,'INVALID_NAME'),kind:text(body.kind,60,'INVALID_KIND'),serialNo:text(body.serial_no,60,'INVALID_SERIAL'),
  brandModel:text(body.brand_model,120,'INVALID_BRAND'),measuringRange:text(body.measuring_range,60,'INVALID_RANGE'),resolution:text(body.resolution,30,'INVALID_RESOLUTION'),
  location:text(body.location,120,'INVALID_LOCATION'),notes:text(body.notes,1000,'INVALID_NOTES'),
  intervalMonths:body.interval_months===undefined||body.interval_months===null||body.interval_months===''?null:(Number.isInteger(body.interval_months)&&body.interval_months>=1&&body.interval_months<=120?body.interval_months:(()=>{throw bad('INVALID_INTERVAL');})())};
 if(update) {
  if(!INSTRUMENT_STATUSES.includes(body.status)) throw bad('INVALID_STATUS');
  return {...input,version:versionValue(body.version),status:body.status};
 }
 const code=typeof body.code==='string'?body.code.trim().toLocaleUpperCase('tr-TR'):body.code;
 if(typeof code!=='string' || !CODE.test(code)) throw bad('INVALID_INSTRUMENT_CODE');
 return {...input,code};
}
export function calibrationInput(body) {
 plainBody(body,['version','calibrated_on','valid_until','result','certificate_no','performed_by','notes']);
 if(!['pass','fail'].includes(body.result)) throw bad('INVALID_RESULT');
 const input={version:versionValue(body.version),calibratedOn:dateValue(body.calibrated_on,'INVALID_DATE'),validUntil:dateValue(body.valid_until,'INVALID_DATE'),result:body.result,
  certificateNo:text(body.certificate_no,100,'INVALID_CERTIFICATE'),performedBy:text(body.performed_by,160,'INVALID_NAME'),notes:text(body.notes,1000,'INVALID_NOTES')};
 if(input.validUntil<input.calibratedOn) throw bad('INVALID_DATE');
 if(input.result==='pass' && !input.certificateNo) throw bad('CERTIFICATE_REQUIRED');
 if(input.result==='fail' && !input.notes) throw bad('REASON_REQUIRED');
 return input;
}
const COLUMNS=`x.id::text AS id,x.code,x.name,x.kind,x.serial_no,x.brand_model,x.measuring_range,x.resolution,x.location,x.interval_months,x.status,x.notes,x.version,x.created_at,x.updated_at,
 c.id::text AS last_id,to_char(c.calibrated_on,'YYYY-MM-DD') AS last_calibrated_on,to_char(c.valid_until,'YYYY-MM-DD') AS last_valid_until,c.result AS last_result,
 c.certificate_no AS last_certificate_no,c.performed_by AS last_performed_by`;
const FROM=`stock.instruments x LEFT JOIN LATERAL (SELECT * FROM stock.calibrations k WHERE k.instrument_id=x.id ORDER BY k.calibrated_on DESC,k.id DESC LIMIT 1) c ON true`;
export const presentInstrument=(row,today,days)=>({id:row.id,code:row.code,name:row.name,kind:row.kind??null,serial_no:row.serial_no??null,brand_model:row.brand_model??null,
 measuring_range:row.measuring_range??null,resolution:row.resolution??null,location:row.location??null,interval_months:row.interval_months??null,status:row.status,notes:row.notes??null,
 version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at),
 last_calibration:row.last_id?{calibrated_on:row.last_calibrated_on,valid_until:row.last_valid_until,result:row.last_result,certificate_no:row.last_certificate_no??null,performed_by:row.last_performed_by??null}:null,
 calibration_state:calibrationState(row,today,days),days_left:row.last_valid_until?daysBetween(today,row.last_valid_until):null});
export function createInstruments(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'stock.instruments',actorId:context.actor.id,requestId:context.requestId});
 const get=async(id,t,{lock=false}={})=>{
  if(lock) await write('SELECT id FROM stock.instruments WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  return (await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE x.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 };
 const view=async(row,t)=>presentInstrument(row,todayIso(),await readSetting(db,'calibration_due_days',t));
 const CONFLICTS={instruments_code_unique:'INSTRUMENT_CODE_TAKEN',instruments_serial_unique:'SERIAL_NO_TAKEN'};
 return Object.freeze({
  // Liste: hurdalar hariç (all=true ile hepsi); durum süzgeci (due: süresi geçmiş / yaklaşan / kalibrasyonsuz / uygun değil).
  async list(rawQuery) {
   onlyQuery(rawQuery,['all','state']);
   const today=todayIso(), days=await readSetting(db,'calibration_due_days');
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${rawQuery.all==='true'?'':`WHERE x.status<>'scrapped'`} ORDER BY x.code`,{},t));
   let items=rows.map(row=>presentInstrument(row,today,days));
   if(rawQuery.state==='due') items=items.filter(item=>['expired','due_soon','none','failed'].includes(item.calibration_state));
   return {items,due_soon_days:days};
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=await view(found(await get(value,t)),t);
    const history=await query(`SELECT k.id::text AS id,to_char(k.calibrated_on,'YYYY-MM-DD') AS calibrated_on,to_char(k.valid_until,'YYYY-MM-DD') AS valid_until,k.result,k.certificate_no,
     k.performed_by,k.notes,k.created_at,u.full_name AS created_by_name FROM stock.calibrations k LEFT JOIN system.users u ON u.id=k.created_by
     WHERE k.instrument_id=CAST(:id AS bigint) ORDER BY k.calibrated_on DESC,k.id DESC`,{id:value},t);
    return {item:{...item,history:history.map(h=>({...h,created_at:iso(h.created_at),created_by:h.created_by_name??null,created_by_name:undefined}))}};
   });
  },
  async create(context,body) {
   const input=instrumentInput(body);
   return runCommand(transaction,context,{name:'stock.instruments.create',parts:{body:input},conflicts:CONFLICTS},async t=>{
    const [row]=await write(`INSERT INTO stock.instruments(created_by,updated_by,code,name,kind,serial_no,brand_model,measuring_range,resolution,location,interval_months,notes)
     VALUES(:actorId,:actorId,:code,:name,:kind,:serialNo,:brandModel,:measuringRange,:resolution,:location,:intervalMonths,:notes) RETURNING id::text AS id`,{actorId:context.actor.id,...input},t);
    await audit(t,context,{action:'stock.instrument.created',entityId:row.id,after:{code:input.code,name:input.name,serial_no:input.serialNo,interval_months:input.intervalMonths}});
    return {status:201,body:{item:await view(await get(row.id,t),t)}};
   });
  },
  async update(context,id,body) {
   const targetId=recordId(id), input=instrumentInput(body,{update:true});
   return runCommand(transaction,context,{name:'stock.instruments.update',parts:{id:targetId,body:input},conflicts:CONFLICTS},async t=>{
    const current=found(await get(targetId,t,{lock:true}));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    await write(`UPDATE stock.instruments SET name=:name,kind=:kind,serial_no=:serialNo,brand_model=:brandModel,measuring_range=:measuringRange,resolution=:resolution,location=:location,
     interval_months=:intervalMonths,status=:status,notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{...input,id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:current.status!==input.status?'stock.instrument.status-changed':'stock.instrument.updated',entityId:targetId,
     before:{code:current.code,status:current.status,serial_no:current.serial_no,location:current.location},after:{code:current.code,status:input.status,serial_no:input.serialNo,location:input.location}});
    return {status:200,body:{item:await view(await get(targetId,t),t)}};
   });
  },
  // Kalibrasyon sonucu (K-084): uygun → sertifika no şart; uygun değil → gerekçe şart. Geçmiş silinmez; kart sürümü artar.
  async calibrate(context,id,body) {
   const targetId=recordId(id), input=calibrationInput(body);
   return runCommand(transaction,context,{name:'stock.calibrations.record',parts:{id:targetId,body:input}},async t=>{
    const current=found(await get(targetId,t,{lock:true}));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(current.status==='scrapped') throw new HttpError(409,'INSTRUMENT_SCRAPPED');
    const [row]=await write(`INSERT INTO stock.calibrations(created_by,instrument_id,calibrated_on,valid_until,result,certificate_no,performed_by,notes)
     VALUES(:actorId,CAST(:id AS bigint),CAST(:calibratedOn AS date),CAST(:validUntil AS date),:result,:certificateNo,:performedBy,:notes) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:targetId,...input},t);
    await write(`UPDATE stock.instruments SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.instrument.calibrated',entityId:targetId,reason:input.result==='fail'?input.notes:null,after:{code:current.code,calibration_id:row.id,
     calibrated_on:input.calibratedOn,valid_until:input.validUntil,result:input.result,certificate_no:input.certificateNo,performed_by:input.performedBy}});
    return {status:201,body:{item:await view(await get(targetId,t),t)}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / ölçüm aletleri ve kalibrasyon (firma mimari belgesi Bölüm 25; K-084). Tablolar stock.instruments, stock.calibrations (salt ekleme).
 * Cihaz kartı (kod, seri no tekil, durum) + kalibrasyon geçmişi; durum: geçerli / 7 gün içinde doluyor / süresi geçti / kalibrasyonsuz / uygun değil /
 * hizmet dışı / hurda. Atölye ölçüm girişine bağlantı (süresi geçmiş cihazla ölçüm engeli) kullanıcı kararıyla sonraya bırakıldı.
 */
