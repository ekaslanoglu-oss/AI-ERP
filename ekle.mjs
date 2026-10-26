import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2), index=args.indexOf('--target');
if(index<0 || !args[index+1]) throw new Error('Kullanım: node ekle.mjs --target "proje yolu" [--apply]');
const target=path.resolve(args[index+1]);
const inside=(parent, child)=>child===parent || child.startsWith(parent+path.sep);
if(inside(root,target)) throw new Error('Hedef paket klasörünün içinde olamaz');
function noLinks(p){
  let current=path.parse(p).root;
  for(const part of p.slice(current.length).split(path.sep).filter(Boolean)){
    current=path.join(current,part);
    let st; try { st=fs.lstatSync(current); } catch(e) { if(e.code!=='ENOENT') throw e; }
    if(st?.isSymbolicLink())throw new Error('Symlink/junction reddedildi: '+current);
  }
}
noLinks(target);
if(!fs.existsSync(target) || !fs.statSync(target).isDirectory())throw new Error('Hedef mevcut bir proje klasörü olmalı');
const digest=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'MANIFEST.json'),'utf8'));
const report={mode:args.includes('--apply')?'apply':'preview',add:[],same:[],conflicts:[]};
for(const entry of manifest.files){
  const p=entry.path;
  if(!p.startsWith('proje/') || p.includes('\\') || p.split('/').some(v=>['.','..',''].includes(v)))throw new Error('Geçersiz manifest yolu');
  const rel=p.slice(6);
  if(rel.split('/').some(v=>['.git','node_modules','.env'].includes(v)))throw new Error('Korunan yol');
  const src=path.join(root,p), dst=path.join(target,rel);
  noLinks(src);noLinks(dst);
  if(!inside(root,src)||!inside(target,dst)||digest(src)!==entry.sha256)throw new Error('Paket bütünlüğü hatası: '+p);
  if(fs.existsSync(dst)){
    if(fs.statSync(dst).isFile()&&digest(dst)===entry.sha256)report.same.push(rel);else report.conflicts.push(rel);
  }else report.add.push(rel);
}
// Bütün kaynaklar ve hedef yolları kontrol edildikten sonra yazılır.
if(report.mode==='apply'){
  for(const rel of report.add){
    const dst=path.join(target,rel);noLinks(dst);
    fs.mkdirSync(path.dirname(dst),{recursive:true});
    fs.copyFileSync(path.join(root,'proje',rel),dst,fs.constants.COPYFILE_EXCL);
  }
}
console.log(JSON.stringify(report,null,2));
