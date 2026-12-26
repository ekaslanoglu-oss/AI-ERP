import {collectInbox,collectPages} from './collect-pages.js';

// İzin ve filtreler her istekte aynı kalır. Gruplu iş emirlerinde anahtar sipariş kimliğidir.
export const allChoices=(load,filters={},identify)=>collectPages(offset=>load({...filters,limit:100,offset}),identify);
export const allAt=(request,path,identify)=>collectPages(offset=>request(path+(path.includes('?')?'&':'?')+'offset='+offset),identify);
export function filtersPending(page,filters){
 return Boolean(page?.applied&&Object.keys({...page.applied,...filters}).some(key=>page.applied[key]!==filters[key]));
}

const queues=[
 ['inbox','Atölye kalite kutusu',['production.shop-floor.use','quality.inspections.decide'],'/production/shop-floor/inbox'],
 ['receipts','Dış proses GKK',['external.dispatches.read','external.receipts.decide-quality'],'/external/receipts?status=pending&limit=100'],
 ['lots','Mal kabul GKK',['stock.items.read','stock.lots.decide-quality'],'/stock/lots?status=quarantine&limit=100'],
 ['finished','Bitmiş ürün çekme',['stock.lots.decide-quality'],'/stock/finished-goods/requests?status=pending&limit=100'],
 ['instruments','Kalibrasyon',['stock.instruments.read'],'/stock/instruments'],
 ['shipments','Sevkiyat',['sales.shipments.read','quality.inspections.decide'],'/sales/shipments?status=open&limit=100'],
 ['nonconformances','Uygunsuzluklar',['quality.nonconformances.read'],'/quality/nonconformances?status=open&limit=100'],
 ['documents','Dokümanlar',['quality.documents.create','quality.documents.release'],'/quality/documents?view=attention&limit=100'],
 ['complaints','Müşteri şikâyetleri',['quality.complaints.read'],'/quality/complaints?status=unanswered&limit=100'],
 ['objectives','Kalite hedefleri',['quality.objectives.read'],'/quality/objectives?attention=explanation&limit=100'],
 ['audits','Denetimler',['quality.audits.read'],'/quality/audits?status=attention&limit=100']
];
export const visibleQueues=rights=>queues.filter(([,,codes])=>codes.some(code=>rights.includes(code)));
export async function qualityData(request,sources){
 const results=await Promise.allSettled(sources.map(([key,,,url])=>{
  if(key==='inbox')return collectInbox(offset=>request(url+'?offset='+offset));
  if(key==='instruments')return request(url);
  return allAt(request,url);
 }));
 const data={},failed=[];
 for(const [i,result] of results.entries()){
  const [key,label]=sources[i];
  if(result.status==='fulfilled')data[key]=result.value;
  else if(result.reason?.status===401)throw result.reason;
  else failed.push(label);
 }
 return {data,failed};
}

export const openJobs=groups=>groups.flatMap(g=>g.work_orders
 .filter(w=>['planned','released'].includes(w.status))
 .map(w=>({...w,customer:g.order.customer})));
