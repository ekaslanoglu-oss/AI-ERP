import {filtersPending} from './page-data.js';

export function calibrationDate(from,count){
 if(!from)return '';
 const d=new Date(from+'T00:00:00Z');
 if(!Number.isFinite(d.getTime()))return '';
 const day=d.getUTCDate();
 d.setUTCMonth(d.getUTCMonth()+Number(count)+1,0);
 d.setUTCDate(Math.min(day,d.getUTCDate()));
 return d.toISOString().slice(0,10);
}

export function ledgerPage(previous,data,filters,offset){
 if(offset&&(!previous||filtersPending(previous,filters)||previous.items.length!==offset))
  throw new Error('Filtre değişti. Listele ile yeniden başlayın.');
 return {...data,applied:{...filters},items:offset?[...previous.items,...data.items]:data.items};
}

export function latestRequest(){
 let version=0;
 return ()=>{const id=++version;return ()=>id===version;};
}
