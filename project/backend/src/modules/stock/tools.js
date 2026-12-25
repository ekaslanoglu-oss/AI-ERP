import {plainBody,bad,bodyId,recordId,requiredText,onlyQuery,paging,versionValue} from '../../core/validation.js';
import {units} from '../../core/format.js';
import {HttpError} from '../../core/http-error.js';
import {runCommand,found} from '../../core/command.js';

const recipients=`SELECT u.id::text AS id,s.full_name AS name,s.employee_no FROM system.staff s
 JOIN system.users u ON u.id=s.user_id WHERE s.active AND u.active`;
const queries={
 units:'SELECT d.id::text AS id,d.code,d.name,d.dimension,d.version FROM stock.units d',
 calibrations:`SELECT d.id::text AS id,d.instrument_id::text AS instrument_id,i.code,i.name,d.result,d.certificate_no,d.performed_by,d.notes,
 to_char(d.calibrated_on,'YYYY-MM-DD') AS calibrated_on,to_char(d.valid_until,'YYYY-MM-DD') AS valid_until
 FROM stock.calibrations d JOIN stock.instruments i ON i.id=d.instrument_id`,
 'tool-life':`SELECT d.id::text AS id,d.item_id::text AS item_id,i.code,i.name,d.kind,d.minutes::text AS minutes,d.occurred_at,m.code AS machine
 FROM stock.tool_life_events d JOIN stock.items i ON i.id=d.item_id LEFT JOIN system.machines m ON m.id=d.machine_id`,
 'tool-loans':`SELECT d.id::text AS id,d.version,d.number,d.status,d.issued_at,d.returned_at,u.full_name AS recipient,
 d.user_id::text AS user_id,x.item_id::text AS item_id,x.lot_id::text AS lot_id,x.quantity::text AS quantity,
 x.return_condition,l.gkk_number,i.code,i.name FROM stock.tool_loans d JOIN stock.tool_loan_lines x ON x.loan_id=d.id
 JOIN system.users u ON u.id=d.user_id JOIN stock.lots l ON l.id=x.lot_id JOIN stock.items i ON i.id=x.item_id`,
 recipients,machines:"SELECT id::text AS id,code,name FROM system.machines WHERE active AND kind='machine'"
};
export function validateIssue(lot,quantity){
 if(lot.item_active===false)throw new HttpError(422,'ITEM_INACTIVE');
 if(lot.item_kind_usage!=='tool')throw bad('INVALID_TOOL');
 if(lot.status!=='released')throw new HttpError(409,'LOT_NOT_RELEASED');
 if(units(quantity)>units(lot.balance)-units(lot.reserved))throw new HttpError(409,'STOCK_NOT_AVAILABLE');
}
export function unitInput(body,update){
 plainBody(body,[update?'version':'code','name','dimension']);
 const code=update?null:requiredText(body.code,20,'INVALID_CODE').toLowerCase();
 if(!update&&!/^[\p{L}0-9._/-]+$/u.test(code))throw bad('INVALID_CODE');
 return {code,name:requiredText(body.name,100,'INVALID_NAME'),dimension:requiredText(body.dimension,60,'INVALID_NAME')};
}
export function toolService({query,write,transaction,audit,getLot,quantityValue}){
 const one=async(type,id,t)=>found((await query(queries[type]+' WHERE d.id=:id',{id},t))[0]);
 async function list(type,raw){
  onlyQuery(raw,['offset','limit']);
  const {offset,limit}=paging(raw);
  return transaction(async t=>{
   const rows=await query(queries[type]+(['recipients','machines'].includes(type)?' ORDER BY 1':' ORDER BY d.id DESC')+' LIMIT :limit OFFSET :offset',{limit:limit+1,offset},t);
   return {items:rows.slice(0,limit),offset,limit,has_more:rows.length>limit};
  });
 }
 async function execute(type,action,id,body,ctx){
  const target=id==null?null:recordId(id),actor=ctx.actor.id;
  const name='stock.'+type+'.'+action;
  const entityType={units:'stock.units','tool-loans':'stock.tool_loans','tool-life':'stock.tool_life_events'}[type];
  return runCommand(transaction,ctx,{name,parts:{target,body},conflicts:{units_code_key:'UNIT_EXISTS'}},async t=>{
   let key=target,before=null;
   const change=action==='update'||action==='return';
   if(change){
    await write('SELECT id FROM '+entityType+' WHERE id=:target FOR UPDATE',{target},t);
    before=await one(type,target,t);
    if(before.version!==versionValue(body?.version))throw new HttpError(409,'VERSION_CONFLICT');
   }
   if(type==='units'){
    const values={...unitInput(body,change),actor,target};
    if(change)await write('UPDATE stock.units SET name=:name,dimension=:dimension,version=version+1,updated_by=:actor,updated_at=now() WHERE id=:target RETURNING id',values,t);
    else key=(await write('INSERT INTO stock.units(code,name,dimension,created_by,updated_by) VALUES(:code,:name,:dimension,:actor,:actor) RETURNING id::text AS id',values,t))[0].id;
   }else if(type==='tool-life'){
    plainBody(body,['item_id','machine_id','kind','minutes']);
    const item=bodyId(body.item_id,'INVALID_TOOL'),kind=body.kind;
    if(!['usage','sharpening'].includes(kind))throw bad('INVALID_TOOL');
    const minutes=quantityValue(body.minutes,'INVALID_QUANTITY',{positive:kind==='usage'});
    const machine=body.machine_id==null?null:bodyId(body.machine_id,'INVALID_MACHINE');
    if(!(await query("SELECT i.id FROM stock.items i WHERE i.id=:item AND i.active AND i.kind IN (SELECT k.key FROM stock.item_kinds k WHERE k.usage='tool') FOR SHARE OF i",{item},t)).length)throw bad('INVALID_TOOL');
    if(machine&&!(await query(queries.machines+' AND id=:machine FOR SHARE',{machine},t)).length)throw bad('INVALID_MACHINE');
    key=(await write(`INSERT INTO stock.tool_life_events(item_id,machine_id,kind,minutes,occurred_at,created_by,updated_by)
     VALUES(:item,:machine,:kind,:minutes,now(),:actor,:actor) RETURNING id::text AS id`,{item,machine,kind,minutes,actor},t))[0].id;
   }else if(action==='issue'){
    plainBody(body,['user_id','quantity','version']);
    const user=bodyId(body.user_id,'INVALID_RECIPIENT'),quantity=quantityValue(body.quantity,'INVALID_QUANTITY');
    const lot=found(await getLot(target,t,{lock:true}));
    if(lot.version!==versionValue(body.version))throw new HttpError(409,'VERSION_CONFLICT');
    validateIssue(lot,quantity);
    if(!(await query(recipients+' AND u.id=:user FOR SHARE OF u,s',{user},t)).length)throw bad('INVALID_RECIPIENT');
    key=(await write(`INSERT INTO stock.tool_loans(number,user_id,status,issued_at,created_by,updated_by)
     VALUES('ZMT-'||nextval('stock.loan_seq')::text,:user,'issued',now(),:actor,:actor) RETURNING id::text AS id`,{user,actor},t))[0].id;
    await write(`INSERT INTO stock.tool_loan_lines(loan_id,item_id,lot_id,quantity,created_by,updated_by)
     VALUES(:key,:item,:target,:quantity,:actor,:actor) RETURNING id`,{key,item:lot.item_id,target,quantity,actor},t);
   }else if(action==='return'){
    plainBody(body,['version','return_condition']);
    if(before.status!=='issued')throw new HttpError(409,'DOCUMENT_STATE');
    const note=requiredText(body.return_condition,250,'REASON_REQUIRED');
    found(await getLot(before.lot_id,t,{lock:true}));
    await write("UPDATE stock.tool_loans SET status='returned',returned_at=now(),updated_at=now(),updated_by=:actor,version=version+1 WHERE id=:target RETURNING id",{target,actor},t);
    await write('UPDATE stock.tool_loan_lines SET return_condition=:note,updated_at=now(),updated_by=:actor,version=version+1 WHERE loan_id=:target RETURNING id',{target,note,actor},t);
   }else throw bad('INVALID_INPUT');
   if(type==='tool-loans')await write('UPDATE stock.lots SET updated_at=now(),updated_by=:actor,version=version+1 WHERE id=:lot RETURNING id',{actor,lot:before?.lot_id??target},t);
   const item=await one(type,key,t);
   await audit(t,ctx,{action:name,entityType,entityId:key,before,after:item});
   return {status:change?200:201,body:{item}};
  });
 }
 return {list,execute,detail:(type,id)=>transaction(async t=>({item:await one(type,recordId(id),t)}))};
}
