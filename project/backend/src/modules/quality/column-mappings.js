// CMM rapor sütun eşleme şablonları (K-120): rapor biçimi başına bir şablon. Rapor tarayıcıda okunur ve sunucuya gitmez;
// burada yalnız şablon saklanır. Atölye personel listesi etkin şablonları taşır (tablet).
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,booleanValue,recordId,onlyQuery,activeFilter } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';

export const DELIMITERS=Object.freeze(['auto','tab','semicolon','comma']);
export const DECIMAL_SEPARATORS=Object.freeze(['dot','comma']);
const POSITION=/^[1-9][0-9]?$/;
const KEYS=['name','software','delimiter','decimal_separator','header_row','balloon_column','value_column','balloon_prefix','notes','active'];

// Gövde doğrulayıcısı (DB gerektirmez; birim testli). Başlık satırı yoksa sütunlar 1–99 numara olmalı.
function fields(body) {
 if(!DELIMITERS.includes(body.delimiter)) throw bad('INVALID_DELIMITER');
 if(!DECIMAL_SEPARATORS.includes(body.decimal_separator)) throw bad('INVALID_DECIMAL_SEPARATOR');
 const headerRow=body.header_row===undefined||body.header_row===null||body.header_row===''?null:body.header_row;
 if(headerRow!==null && (!Number.isInteger(headerRow) || headerRow<1 || headerRow>50)) throw bad('INVALID_HEADER_ROW');
 const balloon=requiredText(body.balloon_column,100,'INVALID_BALLOON_COLUMN'), value=requiredText(body.value_column,100,'INVALID_VALUE_COLUMN');
 if(headerRow===null && (!POSITION.test(balloon) || !POSITION.test(value))) throw bad('COLUMN_NUMBER_REQUIRED');
 if(balloon.toLocaleLowerCase('tr')===value.toLocaleLowerCase('tr')) throw bad('SAME_COLUMN');
 const notes=body.notes===undefined||body.notes===null||(typeof body.notes==='string'&&!body.notes.trim())?null:requiredText(body.notes,1000,'INVALID_MAPPING_NOTES',{multiline:true});
 return {name:requiredText(body.name,100,'INVALID_MAPPING_NAME'),software:optionalText(body.software,60,'INVALID_SOFTWARE'),delimiter:body.delimiter,
  decimalSeparator:body.decimal_separator,headerRow,balloonColumn:balloon,valueColumn:value,balloonPrefix:optionalText(body.balloon_prefix,20,'INVALID_BALLOON_PREFIX'),
  notes,active:body.active===undefined?true:booleanValue(body.active,'INVALID_ACTIVE')};
}
export function createInput(body) {plainBody(body,KEYS);return fields(body);}
export function updateInput(body) {plainBody(body,['version',...KEYS]);return {version:versionValue(body.version),...fields(body)};}

const COLUMNS=`m.id::text AS id,m.name,m.software,m.delimiter,m.decimal_separator,m.header_row,m.balloon_column,m.value_column,m.balloon_prefix,m.notes,m.active,m.version,
 m.created_at,m.updated_at,u.full_name AS updated_by_name`;
export const presentMapping=row=>({id:row.id,name:row.name,software:row.software??null,delimiter:row.delimiter,decimal_separator:row.decimal_separator,header_row:row.header_row??null,
 balloon_column:row.balloon_column,value_column:row.value_column,balloon_prefix:row.balloon_prefix??null,notes:row.notes??null,active:row.active,version:row.version,
 created_at:iso(row.created_at),updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null});
const values=input=>({name:input.name,software:input.software,delimiter:input.delimiter,decimal:input.decimalSeparator,header:input.headerRow,balloon:input.balloonColumn,
 value:input.valueColumn,prefix:input.balloonPrefix,notes:input.notes,active:input.active});
const auditValues=input=>({name:input.name,software:input.software,delimiter:input.delimiter,decimal_separator:input.decimalSeparator,header_row:input.headerRow,
 balloon_column:input.balloonColumn,value_column:input.valueColumn,balloon_prefix:input.balloonPrefix,notes:input.notes,active:input.active});

export function createColumnMappings(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.column_mappings',actorId:context.actor.id,requestId:context.requestId,...entry});
 const detail=async(t,id)=>{const [row]=await query(`SELECT ${COLUMNS} FROM quality.column_mappings m LEFT JOIN system.users u ON u.id=m.updated_by WHERE m.id=CAST(:id AS bigint)`,{id},t);return row?presentMapping(row):null;};
 const result=async(t,id,status=200)=>({status,body:{item:await detail(t,id)}});
 const conflicts={column_mappings_name_unique:'DUPLICATE_MAPPING_NAME'};
 return Object.freeze({
  async list(raw={}) {
   onlyQuery(raw,['active']);
   const active=activeFilter(raw.active);
   const where=active===null?'':`WHERE m.active=${active?'true':'false'}`;
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM quality.column_mappings m LEFT JOIN system.users u ON u.id=m.updated_by ${where} ORDER BY m.active DESC,lower(m.name) LIMIT 200`,{},t));
   return {items:rows.map(presentMapping)};
  },
  async detail(id) {
   const value=recordId(id);
   return {item:found(await transaction(t=>detail(t,value)))};
  },
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.column-mappings.create',parts:{body:input},conflicts},async t=>{
    const [{id}]=await write(`INSERT INTO quality.column_mappings(created_by,updated_by,name,software,delimiter,decimal_separator,header_row,balloon_column,value_column,balloon_prefix,notes,active)
     VALUES(:actorId,:actorId,:name,:software,:delimiter,:decimal,:header,:balloon,:value,:prefix,:notes,:active) RETURNING id::text AS id`,{actorId:context.actor.id,...values(input)},t);
    await audit(t,context,{action:'quality.column-mapping.created',entityId:id,after:auditValues(input)});
    return result(t,id,201);
   });
  },
  async update(context,id,body) {
   const targetId=recordId(id), input=updateInput(body);
   return runCommand(transaction,context,{name:'quality.column-mappings.update',parts:{id:targetId,body:input},conflicts},async t=>{
    const [row]=await write(`SELECT ${COLUMNS} FROM quality.column_mappings m LEFT JOIN system.users u ON u.id=m.updated_by WHERE m.id=CAST(:id AS bigint) FOR UPDATE OF m`,{id:targetId},t);
    if(!row) throw new HttpError(404,'NOT_FOUND');
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    await write(`UPDATE quality.column_mappings SET name=:name,software=:software,delimiter=:delimiter,decimal_separator=:decimal,header_row=:header,balloon_column=:balloon,
     value_column=:value,balloon_prefix=:prefix,notes=:notes,active=:active,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,actorId:context.actor.id,...values(input)},t);
    const before=presentMapping(row);
    await audit(t,context,{action:'quality.column-mapping.updated',entityId:targetId,
     before:{name:before.name,software:before.software,delimiter:before.delimiter,decimal_separator:before.decimal_separator,header_row:before.header_row,
      balloon_column:before.balloon_column,value_column:before.value_column,balloon_prefix:before.balloon_prefix,notes:before.notes,active:before.active},after:auditValues(input)});
    return result(t,targetId);
   });
  },
 });
}

// production modülü için (çağıranın transaction'ında): tablette kullanılacak etkin şablonlar.
export function createColumnMappingReader() {
 return Object.freeze({
  async active(t) {
   requireTransaction(t);
   const rows=await t.sequelize.query(`SELECT ${COLUMNS} FROM quality.column_mappings m LEFT JOIN system.users u ON u.id=m.updated_by WHERE m.active ORDER BY lower(m.name) LIMIT 200`,
    {transaction:t,type:QueryTypes.SELECT});
   return rows.map(row=>{const {created_at:_c,updated_at:_u,updated_by:_b,version:_v,active:_a,notes:_n,...rest}=presentMapping(row);return rest;});
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / CMM rapor sütun eşleme şablonları (K-120). Şablon rapor biçimine göredir (parçaya bağlı değil): ayırıcı, ondalık, başlık satırı,
 * balon no ve değer sütunu (başlık adı ya da numara), balon no öneki. Ad tekildir (büyük/küçük harf farkı sayılmaz). Silinmez, pasife alınır.
 * Raporun okunması ve balonlarla eşleşmesi tarayıcıdadır (frontend features/quality/cmm-import.js); sunucu ölçümleri olağan atölye komutunda doğrular.
 */
