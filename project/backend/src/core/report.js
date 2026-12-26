// Raporların ortak parçaları (K-137): dönem denetimi, dönem koşulları ve satır sınırı. Raporlar salt okunur; hesaplar kaydın sahibi olan modüldedir.
import { QueryTypes } from 'sequelize';
import { trimDecimal } from './format.js';
import { requireTransaction } from './transaction.js';
import { bad,onlyQuery } from './validation.js';
// Tek raporda en çok gün ve tablo başına en çok satır. Fazlası kesilir ve yanıtta "truncated" ile bildirilir (sessizce eksik gösterilmez).
export const MAX_REPORT_DAYS=1100, REPORT_ROWS=5000;
function day(value) {
 if(typeof value!=='string' || !/^20\d\d-\d\d-\d\d$/.test(value)) throw bad('INVALID_REPORT_PERIOD');
 const date=new Date(value+'T00:00:00Z');
 if(Number.isNaN(date.getTime()) || date.toISOString().slice(0,10)!==value) throw bad('INVALID_REPORT_PERIOD');
 return date.getTime();
}
// Dönem: iki gün de dahildir, İstanbul takvimiyle.
export function reportPeriod(query={}) {
 onlyQuery(query,['from','to']);
 const from=day(query.from), to=day(query.to), days=(to-from)/86400000+1;
 if(days<1) throw bad('INVALID_REPORT_PERIOD');
 if(days>MAX_REPORT_DAYS) throw bad('REPORT_PERIOD_TOO_LONG');
 return {from:query.from,to:query.to};
}
export const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
// Gün sütunu ve zaman damgası sütunu için dönem koşulu (:from, :to).
export const inPeriod=column=>`${column} BETWEEN CAST(:from AS date) AND CAST(:to AS date)`;
export const localDay=column=>`(${column} AT TIME ZONE 'Europe/Istanbul')::date`;
export const localInPeriod=column=>inPeriod(localDay(column));
// Çağıranın transaction'ında okuyucu: one tek satır, table satır sınırlı tablo. decimals: sondaki sıfırları atılacak alanlar.
export function reportReader(t,period) {
 requireTransaction(t);
 const read=(sql,extra={})=>t.sequelize.query(sql,{replacements:{...period,...extra},transaction:t,type:QueryTypes.SELECT});
 const clean=(row,decimals)=>{const copy={...row};for(const key of decimals) copy[key]=copy[key]===null||copy[key]===undefined?null:trimDecimal(copy[key]);return copy;};
 return Object.freeze({
  async one(sql,decimals=[]) {return clean((await read(sql))[0],decimals);},
  async table(sql,decimals=[]) {
   const rows=await read(`${sql} LIMIT :reportLimit`,{reportLimit:REPORT_ROWS+1});
   return {rows:rows.slice(0,REPORT_ROWS).map(row=>clean(row,decimals)),truncated:rows.length>REPORT_ROWS};
  },
 });
}
