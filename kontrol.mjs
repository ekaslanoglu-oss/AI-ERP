import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const manifest=json('MANIFEST.json');
for(const f of manifest.files){
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f.path))).digest('hex'),f.sha256,f.path);
}
const base='proje/docs/v3/catalogs/';
const tables=json(base+'tables.json'), names=new Set(tables.map(t=>t.schema+'.'+t.table));
assert.equal(names.size,tables.length);
for(const t of tables){
 const fields=[...t.fields.map(f=>f.name),...t.relations.map(r=>r.field)];
 assert.equal(fields.length,new Set(fields).size,t.schema+'.'+t.table+' duplicate field');
 for(const r of t.relations)assert.ok(names.has(r.target),'Missing FK '+r.target);
 assert.ok(fs.existsSync(path.join(root,'proje',t.modelPath)));
}
const endpoints=json(base+'endpoints.json'), perms=new Set(json(base+'permissions.json').map(p=>p.code));
assert.equal(new Set(endpoints.map(e=>e.method+' '+e.path)).size,endpoints.length);
for(const e of endpoints)if(e.permission!==null)assert.ok(perms.has(e.permission),e.permission);
for(const s of json(base+'screens.json'))assert.ok(perms.has(s.permission));
const login=endpoints.find(e=>e.path==='/api/v1/auth/login');
assert.ok(login && login.auth!=='user' && login.permission===null);
console.log(JSON.stringify({status:'ok',files:manifest.files.length,tables:tables.length,foreignKeys:json(base+'relations.json').length,endpoints:endpoints.length,note:'Mimari tutarlılık kontrolü; çalışan ERP testi değildir'},null,2));
