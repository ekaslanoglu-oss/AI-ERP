// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
import { bad,likePattern } from './validation.js';
// Tür başına gösterilen sonuç, en kısa arama ve en çok kelime.
export const RESULT_LIMIT=6, MIN_LENGTH=2, MAX_WORDS=6;
// Büyük / küçük ve Türkçe harf farkı gözetilmez (ÖRNEK = örnek = ornek). İki tarafta aynı tablo kullanılır; veritabanının dil ayarına bağlı değildir.
const FROM='ABCDEFGHIJKLMNOPQRSTUVWXYZÇĞİÖŞÜÂÎÛçğıöşüâîû', TO='abcdefghijklmnopqrstuvwxyzcgiosuaiucgiosuaiu';
const MAP=new Map([...FROM].map((char,i)=>[char,TO[i]]));
export const fold=text=>[...text.normalize('NFC')].map(char=>MAP.get(char)??char).join('');
export const foldSql=expression=>`translate(${expression},'${FROM}','${TO}')`;
// Arama metni → kelimeler (hepsi geçmeli). Çok kısa aramada null: sonuç yok.
export function searchTerms(value) {
 if(value===undefined) return null;
 if(typeof value!=='string' || [...value].length>100 || /[\u0000-\u001f\u007f]/.test(value)) throw bad('INVALID_FILTER');
 const text=fold(value.trim()).replace(/\s+/g,' ');
 if([...text].length<MIN_LENGTH) return null;
 return {text,words:[...new Set(text.split(' '))].slice(0,MAX_WORDS)};
}
// Tek kaynak: head kaydın numarası / kodu; texts aranan bütün alanlar. Sıra: numara aynı → numara böyle başlıyor → içinde geçiyor; sonra en yeni.
export async function searchRows(db,{from,where='true',id,head,select,texts},{text,words}) {
 const replacements={full:text,prefix:likePattern(text).slice(1),limit:RESULT_LIMIT+1};
 words.forEach((word,i)=>{replacements['w'+i]=likePattern(word);});
 return db.query(`SELECT *,CASE WHEN head_key=:full THEN 0 WHEN head_key LIKE :prefix THEN 1 ELSE 2 END AS rank FROM (
  SELECT ${id} AS sort_id,${id}::text AS id,${head} AS head,${foldSql(`COALESCE(${head},'')`)} AS head_key,${select},${foldSql(`concat_ws(' ',${[head,...texts].join(',')})`)} AS hay FROM ${from} WHERE ${where}) x
  WHERE ${words.map((_,i)=>`hay LIKE :w${i}`).join(' AND ')} ORDER BY rank,sort_id DESC LIMIT :limit`,{replacements,type:QueryTypes.SELECT});
}
// Dolu parçaları birleştirir.
const join=(...parts)=>parts.filter(Boolean).join(' · ');
// Satır → sonuç: {id,title,text,rank}.
export const hit=(row,...parts)=>({id:row.id,title:row.head,text:join(...parts),rank:row.rank});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / genel aramanın ortak yardımcıları (K-135). Her modül kendi kayıtlarını search.js dosyasında arar ve index.js'ten açar;
 * search modülü bunları kişinin izinlerine göre toplar. where / head / texts yalnız koddan gelir; kullanıcı metni her zaman parametredir.
 */
