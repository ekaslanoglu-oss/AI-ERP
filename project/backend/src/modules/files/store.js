// Dosya deposu (K-130): içerik FILE_STORAGE_DIR klasöründe, kimliği core.files'ta. Klasör tanımlı değilse yükleme kapalıdır (503).
import { createHash,randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir,open,rename,rm,stat } from 'node:fs/promises';
import { join } from 'node:path';
import { QueryTypes } from 'sequelize';
import { HttpError } from '../../core/http-error.js';
import { bad,requiredText } from '../../core/validation.js';
import { appendAudit } from '../../core/audit/append.js';

const MB=1024*1024;
const starts=(...options)=>head=>options.some(bytes=>head.subarray(0,bytes.length).equals(Buffer.from(bytes)));
const zip=starts([0x50,0x4b,0x03,0x04]), ole=starts([0xd0,0xcf,0x11,0xe0]), step=head=>head.toString('latin1').replace(/^\u00ef\u00bb\u00bf/,'').trimStart().startsWith('ISO-10303-21');
// Uzantı → içerik imzası ve en büyük boyut. İçeriği uzantısına uymayan dosya reddedilir.
export const FILE_KINDS=Object.freeze({
 pdf:{check:starts([...Buffer.from('%PDF-')]),max:25*MB},docx:{check:zip,max:25*MB},xlsx:{check:zip,max:25*MB},doc:{check:ole,max:25*MB},xls:{check:ole,max:25*MB},
 jpg:{check:starts([0xff,0xd8,0xff]),max:25*MB},jpeg:{check:starts([0xff,0xd8,0xff]),max:25*MB},png:{check:starts([0x89,0x50,0x4e,0x47]),max:25*MB},
 dwg:{check:starts([...Buffer.from('AC10')]),max:100*MB},step:{check:step,max:100*MB},stp:{check:step,max:100*MB},
});
export function fileName(value) {
 const name=requiredText(value,200,'INVALID_FILE_NAME');
 if(/[\\/:*?"<>|]/.test(name)) throw bad('INVALID_FILE_NAME');
 const extension=/\.([A-Za-z0-9]{2,5})$/.exec(name)?.[1].toLowerCase();
 if(!extension || !Object.hasOwn(FILE_KINDS,extension)) throw new HttpError(415,'FILE_TYPE_NOT_ALLOWED');
 return {name,extension};
}

// Hiçbir kayda bağlanmamış dosya (f). Dosyaya bağlanan yeni tablo yalnız buraya eklenir.
const UNUSED=`NOT EXISTS (SELECT 1 FROM quality.document_revisions r WHERE r.file_id=f.id) AND NOT EXISTS (SELECT 1 FROM quality.audit_files a WHERE a.file_id=f.id)`;

export function createFileStore(db,{dir}={}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const pathOf=key=>join(dir,key.slice(0,2),key);
 const requireDir=()=>{if(!dir) throw new HttpError(503,'FILE_STORAGE_DISABLED');};
 // 24 saatten eski, hiçbir kayda bağlanmamış yüklemeler (form yarıda bırakılmış) silinir.
 async function cleanup() {
  const rows=await query(`DELETE FROM core.files f WHERE f.created_at<now()-interval '24 hours'
   AND ${UNUSED} RETURNING f.storage_key::text AS key`,{});
  for(const row of rows) await rm(pathOf(row.key),{force:true});
 }
 return Object.freeze({
  enabled:Boolean(dir),
  // İstek akışını geçici dosyaya yazar; boyut ve içerik denetlenince yerine taşır, sonra kaydı açar. Aynı kişinin bağlanmamış aynı dosyası yeniden açılmaz.
  async save(context,rawName,stream) {
   requireDir();
   const {name,extension}=fileName(rawName), kind=FILE_KINDS[extension], key=randomUUID(), target=pathOf(key), part=target+'.part';
   await mkdir(join(dir,key.slice(0,2)),{recursive:true});
   const hash=createHash('sha256');let size=0,head=Buffer.alloc(0),kept=false;
   try {
    const handle=await open(part,'wx');
    try {
     for await(const chunk of stream.iterator({destroyOnReturn:false})) {// erken hatada bağlantı kopmasın, 413 yanıtı gitsin
      size+=chunk.length;
      if(size>kind.max) throw new HttpError(413,'FILE_TOO_LARGE');
      if(head.length<256) head=Buffer.concat([head,chunk.subarray(0,256-head.length)]);
      hash.update(chunk);
      for(let done=0;done<chunk.length;) done+=(await handle.write(chunk,done)).bytesWritten;
     }
     await handle.sync();
    } finally {await handle.close();}
    if(!size) throw bad('FILE_EMPTY');
    if(!kind.check(head)) throw new HttpError(415,'FILE_CONTENT_MISMATCH');
    const values={actorId:context.actor.id,name,extension,size:String(size),sha:hash.digest('hex'),key};
    const same=async()=>(await query(`SELECT f.id::text AS id FROM core.files f WHERE f.created_by=:actorId AND f.name=:name AND f.sha256=:sha AND f.created_at>now()-interval '12 hours'
     AND ${UNUSED} ORDER BY f.id DESC LIMIT 1`,values))[0];
    let id=(await same())?.id;
    if(!id) {
     await rename(part,target);
     id=await db.transaction(async t=>{
      const [row]=await query(`INSERT INTO core.files(created_by,name,extension,size_bytes,sha256,storage_key)
       VALUES(:actorId,:name,:extension,CAST(:size AS bigint),:sha,CAST(:key AS uuid)) RETURNING id::text AS id`,values,t);
      await appendAudit(t,{action:'core.file.uploaded',entityType:'core.files',entityId:row.id,actorId:context.actor.id,requestId:context.requestId,
       after:{name,size_bytes:size,sha256:values.sha}});
      return row.id;
     });
     kept=true;
     await cleanup().catch(()=>{});// temizlik yüklemeyi bozmaz; sonraki yüklemede yeniden denenir
    }
    return {id,name,extension,size};
   } finally {
    await rm(part,{force:true});
    if(!kept) await rm(target,{force:true});
   }
  },
  // Kayda bağlanacak dosya: yükleyen kişi ile bağlayan aynı olmalı, dosya boşta olmalı (satır kilitlenir).
  async claim(t,id,actorId) {
   const [row]=await query(`SELECT f.id::text AS id,f.name FROM core.files f WHERE f.id=CAST(:id AS bigint) AND f.created_by=:actorId FOR UPDATE OF f`,{id,actorId},t);
   // Boşta mı denetimi kilitten sonra ayrı sorguda: eşzamanlı bağlamanın sonucu görülür.
   const [free]=row?await query(`SELECT f.id FROM core.files f WHERE f.id=CAST(:id AS bigint) AND ${UNUSED}`,{id},t):[];
   if(!free) throw new HttpError(422,'FILE_NOT_AVAILABLE');
   return row;
  },
  // İndirme akışı; klasörde yoksa veya boyutu tutmuyorsa sahte başarı dönmez.
  async read(id) {
   requireDir();
   const [row]=await query(`SELECT name,extension,size_bytes::text AS size,storage_key::text AS key FROM core.files WHERE id=CAST(:id AS bigint)`,{id});
   if(!row) throw new HttpError(404,'NOT_FOUND');
   const info=await stat(pathOf(row.key)).catch(()=>null);
   if(!info || String(info.size)!==row.size) throw new HttpError(503,'FILE_MISSING');
   return {name:row.name,size:info.size,stream:()=>createReadStream(pathOf(row.key))};
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: files modülü / dosya deposu (K-130). Dosya adı diske yazılmaz (rastgele anahtar), uzantı ve içerik imzası denetlenir, SHA-256 saklanır.
 * Yerel sunucuya geçişte yalnız FILE_STORAGE_DIR değişir. Yedek için BACKUP_DOCUMENT_DIR aynı klasörü göstermelidir.
 */
