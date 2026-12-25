import { RESULT_LIMIT,searchTerms } from '../../core/search.js';
import { onlyQuery } from '../../core/validation.js';
// Genel arama (K-135): kişinin izinli olduğu kayıt türlerinde arar. Arama metni loglanmaz.
export const createSearch=(sources,{logger=console}={})=>Object.freeze({
 async search(actor,query={}) {
  onlyQuery(query,['q']);
  const input=searchTerms(query.q), groups=[], failed=[];
  if(!input) return {groups,failed};
  // Sırayla: tek bağlantı kullanır. Okunamayan kaynak diğerlerini düşürmez.
  for(const [type,codes,read] of sources) {
   if(!codes.some(code=>actor.permissions.includes(code))) continue;
   try {
    const rows=await read(input,actor.permissions);
    if(rows.length) groups.push({type,rank:rows[0].rank,more:rows.length>RESULT_LIMIT,items:rows.slice(0,RESULT_LIMIT).map(({id,title,text})=>({id,title,text}))});
   } catch(error) {
    const state=error?.original?.code??error?.parent?.code;
    logger.error(JSON.stringify({level:'error',code:'SEARCH_SOURCE_FAILED',source:type,sql_state:typeof state==='string'&&/^[0-9A-Z]{5}$/.test(state)?state:'UNKNOWN'}));
    failed.push(type);
   }
  }
  // Numarası aynı olan kaydın türü en üstte; eşitlikte kaynak sırası korunur.
  return {groups:groups.sort((a,b)=>a.rank-b.rank).map(({rank,...group})=>group),failed};
 },
});
