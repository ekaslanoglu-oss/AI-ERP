import {units,unitsText} from '../../core/format.js';
import {HttpError} from '../../core/http-error.js';
import {runCommand,found} from '../../core/command.js';
import {plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,bad} from '../../core/validation.js';

const conflict=code=>{throw new HttpError(409,code);};
export function countDifference(lot,doc){
 if(lot.location_id!==doc.location_id||lot.last_move!==doc.movement_id||units(lot.balance)!==units(doc.system_qty))conflict('COUNT_CHANGED');
 if(units(doc.counted_qty)<units(lot.reserved))conflict('STOCK_RESERVED');
 const delta=units(doc.counted_qty)-units(lot.balance);
 if(delta&&!doc.reason?.trim())throw bad('REASON_REQUIRED');
 return unitsText(delta);
}
export function checkTransfer(lot,destination,quantity){
 if(lot.status!=='released')conflict('LOT_NOT_RELEASED');
 if(!lot.location_id||lot.location_id===destination)throw bad('INVALID_LOCATION');
 if(units(lot.reserved)>0n)conflict('STOCK_RESERVED');
 if(units(lot.balance)<=0n||units(lot.balance)!==units(quantity))conflict('WHOLE_LOT_REQUIRED');
}
const header=`d.id::text AS id,d.number,d.version,d.status,d.created_at,d.updated_at,u.full_name AS actor,
 l.id::text AS lot_id,l.gkk_number,l.lot_no,i.code AS item_code,i.name AS item_name,i.unit`;
const joins=`JOIN stock.lots l ON l.id=x.lot_id JOIN stock.items i ON i.id=l.item_id LEFT JOIN system.users u ON u.id=d.updated_by`;
const sources={
 warehouses:`SELECT d.id::text AS id,d.code,d.name,d.version,
  COALESCE((SELECT json_agg(json_build_object('id',s.id::text,'code',s.code) ORDER BY s.code) FROM stock.locations s WHERE s.warehouse_id=d.id),'[]') AS locations FROM stock.warehouses d`,
 stocktakes:`SELECT ${header},d.reason,d.counted_at,d.approved_at,x.location_id::text AS location_id,s.code AS source,
  w.code AS warehouse,x.system_qty::text AS system_qty,x.counted_qty::text AS counted_qty,(x.counted_qty-x.system_qty)::text AS difference,
  x.movement_id::text AS movement_id FROM stock.stocktakes d JOIN stock.stocktake_lines x ON x.stocktake_id=d.id
  JOIN stock.locations s ON s.id=x.location_id JOIN stock.warehouses w ON w.id=d.warehouse_id ${joins}`,
 transfers:`SELECT ${header},d.dispatched_at,d.received_at,x.quantity::text AS quantity,x.from_location_id::text AS location_id,
  x.to_location_id::text AS destination_id,s.code AS source,b.code AS destination,w.code AS warehouse,v.code AS target_warehouse
  FROM stock.transfers d JOIN stock.transfer_lines x ON x.transfer_id=d.id JOIN stock.locations s ON s.id=x.from_location_id
  JOIN stock.locations b ON b.id=x.to_location_id JOIN stock.warehouses w ON w.id=d.from_warehouse_id
  JOIN stock.warehouses v ON v.id=d.to_warehouse_id ${joins}`
};
export function documentService({query,write,transaction,audit,getLot,movement,quantityValue}){
 const one=async(type,id,t)=>found((await query(sources[type]+' WHERE d.id=CAST(:id AS bigint)',{id},t))[0]);
 async function shelf(id,t){
  const [row]=await write('SELECT id::text AS id,warehouse_id::text AS warehouse_id,active FROM stock.locations WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  if(!row?.active||!row.warehouse_id)throw bad('SHELF_NOT_ASSIGNED');
  return row;
 }
 async function updateLot(t,lot,actor,location){
  await write(`UPDATE stock.lots SET location_id=CAST(:location AS bigint),version=version+1,updated_by=:actor,updated_at=now() WHERE id=CAST(:id AS bigint) RETURNING id`,{id:lot.id,location,actor},t);
 }
 async function execute(type,action,id,body,ctx){
  if(!Object.hasOwn(sources,type))throw bad('INVALID_FILTER');
  const warehouse=type==='warehouses',count=type==='stocktakes',create=action==='create';
  const target=create?null:recordId(id);
  const fields=warehouse?['name',...(create?['code']:['location_id'])]:create?['lot_id',...(count?[]:['destination_id','quantity'])]:action==='count'?['quantity','reason']:[];
  plainBody(body,create?fields:['version',...fields]);
  const version=create?null:versionValue(body.version),actor=ctx.actor.id;
  const name='stock.'+type+'.'+action;
  return runCommand(transaction,ctx,{name,parts:{target,body},conflicts:{warehouses_code_key:'WAREHOUSE_CODE_TAKEN'}},async t=>{
   let key=target,doc=null;
   if(!create){
    // Kaynak adı yalnız sabit route listesinden gelir.
    await write('SELECT id FROM stock.'+type+' WHERE id=CAST(:id AS bigint) FOR UPDATE',{id:key},t);
    doc=await one(type,key,t);
    if(doc.version!==version)conflict('VERSION_CONFLICT');
   }
   if(warehouse){
    const title=requiredText(body.name,120,'INVALID_NAME');
    if(create){
     const code=requiredText(body.code,30,'INVALID_CODE').toUpperCase();
     if(!/^[A-Z0-9][A-Z0-9._/-]*$/.test(code))throw bad('INVALID_CODE');
     key=(await write(`INSERT INTO stock.warehouses(code,name,allow_negative,created_by,updated_by) VALUES(:code,:title,false,:actor,:actor) RETURNING id::text AS id`,{code,title,actor},t))[0].id;
    }else{
     if(body.location_id!=null){
      const location=bodyId(body.location_id,'INVALID_LOCATION');
      const linked=await write(`UPDATE stock.locations SET warehouse_id=:key,updated_by=:actor,updated_at=now(),version=version+1
       WHERE id=:location AND active AND warehouse_id IS NULL RETURNING id`,{key,location,actor},t);
      if(!linked.length)conflict('SHELF_ALREADY_ASSIGNED');
     }
     await write(`UPDATE stock.warehouses SET name=:title,updated_by=:actor,updated_at=now(),version=version+1 WHERE id=:key RETURNING id`,{key,title,actor},t);
    }
   }else{
    const lot=found(await getLot(create?bodyId(body.lot_id,'INVALID_LOT'):doc.lot_id,t,{lock:true,receiving:action==='receive'}));
    const common={actor,lot:lot.id,item:lot.item_id,src:lot.location_id,balance:lot.balance,last:lot.last_move,key};
    if(create){
     if(!lot.location_id)throw bad('SHELF_NOT_ASSIGNED');
     const dest=count?null:bodyId(body.destination_id,'INVALID_LOCATION');
     if(!count)checkTransfer(lot,dest,quantityValue(body.quantity,'INVALID_QUANTITY'));
     const shelves=new Map();
     for(const loc of [lot.location_id,dest].filter(Boolean).sort())shelves.set(loc,await shelf(loc,t));
     const values={...common,dest,fromId:shelves.get(lot.location_id).warehouse_id,toId:shelves.get(dest)?.warehouse_id??null};
     if(count){
      key=(await write(`INSERT INTO stock.stocktakes(number,status,warehouse_id,created_by,updated_by)
       VALUES('SYM-'||nextval('stock.document_seq')::text,'draft',:fromId,:actor,:actor) RETURNING id::text AS id`,values,t))[0].id;
      await write(`INSERT INTO stock.stocktake_lines(stocktake_id,item_id,lot_id,location_id,system_qty,movement_id,created_by,updated_by)
       VALUES(:key,:item,:lot,:src,:balance,:last,:actor,:actor) RETURNING id`,{...values,key},t);
     }else{
      key=(await write(`INSERT INTO stock.transfers(number,status,from_warehouse_id,to_warehouse_id,created_by,updated_by)
       VALUES('TRF-'||nextval('stock.document_seq')::text,'draft',:fromId,:toId,:actor,:actor) RETURNING id::text AS id`,values,t))[0].id;
      await write(`INSERT INTO stock.transfer_lines(transfer_id,lot_id,quantity,from_location_id,to_location_id,created_by,updated_by)
       VALUES(:key,:lot,:balance,:src,:dest,:actor,:actor) RETURNING id`,{...values,key},t);
     }
    }else if(count){
     if(lot.location_id!==doc.location_id)conflict('COUNT_CHANGED');
     if(action==='count'&&['draft','counted'].includes(doc.status)){
      const quantity=quantityValue(body.quantity,'INVALID_QUANTITY',{positive:false}),reason=optionalText(body.reason,900,'INVALID_REASON');
      if(units(quantity)!==units(lot.balance)&&!reason)throw bad('REASON_REQUIRED');
      await write(`UPDATE stock.stocktake_lines SET system_qty=:balance,counted_qty=:quantity,movement_id=:last,updated_by=:actor,updated_at=now(),version=version+1
       WHERE stocktake_id=:key RETURNING id`,{...common,quantity},t);
      await write(`UPDATE stock.stocktakes SET status='counted',counted_at=now(),counted_by=:actor,reason=:reason,updated_by=:actor,updated_at=now(),version=version+1
       WHERE id=:key RETURNING id`,{...common,reason},t);
     }else if(action==='approve'&&doc.status==='counted'){
      const delta=countDifference(lot,doc);
      if(units(delta)!==0n){
       await movement(t,ctx,{lotId:lot.id,itemId:lot.item_id,kind:'adjustment',quantity:delta,reason:doc.number+' · '+doc.reason});
       await updateLot(t,lot,actor,lot.location_id);
      }
      await write(`UPDATE stock.stocktakes SET status='approved',approved_at=now(),updated_by=:actor,updated_at=now(),version=version+1 WHERE id=:key RETURNING id`,common,t);
     }else conflict('DOCUMENT_STATE');
    }else{
     const dispatch=action==='dispatch';
     if(dispatch?doc.status!=='draft':action!=='receive'||doc.status!=='dispatched')conflict('DOCUMENT_STATE');
     if(dispatch){
      if(lot.location_id!==doc.location_id)conflict('VERSION_CONFLICT');
      checkTransfer(lot,doc.destination_id,doc.quantity);
     }else if(lot.transit_id!==key||units(lot.balance)!==0n)conflict('DOCUMENT_STATE');
     await shelf(doc.destination_id,t);
     await movement(t,ctx,{lotId:lot.id,itemId:lot.item_id,kind:dispatch?'transfer_out':'transfer_in',
      quantity:(dispatch?'-':'')+doc.quantity,reason:doc.number+' · '+doc.source+' → '+doc.destination});
     await updateLot(t,lot,actor,dispatch?null:doc.destination_id);
     await write(`UPDATE stock.transfers SET ${dispatch?"status='dispatched',dispatched_at=now(),dispatched_by=:actor":"status='received',received_at=now()"},
      updated_by=:actor,updated_at=now(),version=version+1 WHERE id=:key RETURNING id`,common,t);
    }
   }
   const item=await one(type,key,t);
   await audit(t,ctx,{action:name,entityType:'stock.'+type,entityId:key,before:doc,after:item,reason:item.reason??null});
   return {status:create?201:200,body:{item}};
  });
 }
 return {execute,detail:(type,id)=>transaction(async t=>({item:await one(type,recordId(id),t)})),
  list:(type,raw)=>transaction(async t=>{
   onlyQuery(raw,['offset','limit']);
   const {offset,limit}=paging(raw);
   const rows=await query(sources[type]+' ORDER BY d.id DESC LIMIT :limit OFFSET :offset',{limit:limit+1,offset},t);
   return {items:rows.slice(0,limit),has_more:rows.length>limit,limit,offset};
  })};
}
