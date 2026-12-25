// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Bir kaynaktan alınacak en çok uyarı (en acil olanlar önce); fazlası varsa liste "devamı var" der.
export const ALERT_LIMIT=200;
// Türkiye günü (YYYY-MM-DD).
export const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
// 2026-12-25 → 25.12.2026
export const trDate=value=>value.split('-').reverse().join('.');
// Dolu parçaları birleştirir.
export const joinText=(...parts)=>parts.filter(Boolean).join(' · ');
// Salt okuma sorgusu; bir fazla satır istenir ki sınırın aşıldığı anlaşılsın.
export const alertQuery=db=>(sql,replacements={})=>db.query(sql+' LIMIT :alertLimit',{replacements:{...replacements,alertLimit:ALERT_LIMIT+1},type:QueryTypes.SELECT});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / uyarı okuyucularının ortak yardımcıları (K-134).
 * Her modül kendi uyarılarını kendi alerts.js dosyasında okur ve index.js'ten açar; notifications modülü bunları izne göre toplar.
 * Uyarı biçimi: {key,type,severity: danger|warning|info,title,text,date}. key, kaydı ve durumunu birlikte taşır: durum değişince
 * (ör. termin yaklaştı → geçti) anahtar değişir ve bildirim yeniden okunmamış olur.
 */
