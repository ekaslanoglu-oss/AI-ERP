// Aday sayfası boş sonuç üretse bile sunucunun devam işaretini izle.
export async function collectPages(fetchPage, identify=row=>row.id) {
 const rows=new Map();
 let offset=0;
 for (;;) {
  const page=await fetchPage(offset);
  for(const row of page.items) {
   const key=identify(row);
   if(key==null) throw new Error('Liste satırı kimliği eksik.');
   rows.set(key,row);
  }
  const consumed=offset+page.items.length;
  const next='next_offset' in page ? page.next_offset :
   (page.has_more || (page.total!=null && consumed<page.total) ? consumed : null);
  if(next===null) return {items:[...rows.values()]};
  if(!Number.isSafeInteger(next)||next<=offset) throw new Error('Liste tamamlanamadı. Yeniden deneyin.');
  offset=next;
 }
}

export async function collectInbox(fetchPage) {
 const groups=['entries','setups','nonconformances'];
 const result=Object.fromEntries(groups.map(key=>[key,[]]));
 const {items}=await collectPages(async offset=>{
  const page=await fetchPage(offset);
  return {next_offset:page.next_offset,items:groups.flatMap(key=>page[key].map(row=>({key,row})))};
 },item=>item.key+':'+item.row.id);
 for(const {key,row} of items) result[key].push(row);
 return result;
}
