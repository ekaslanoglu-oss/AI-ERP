import {matchPath} from 'react-router';
const records = new Set(['external','customers','suppliers','fai-reports','orders','quotes','corrective-actions','work-orders','control-plans','nonconformances','shop-floor']);
const identifier = /^(?:[1-9]\d{0,19}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i;
const floorTabs=['pin','inbox'];


export function address(view, part) {
  return '/erp/'+encodeURIComponent(view)+(part?'/'+encodeURIComponent(part):'');
}

// Keys are always checked against the authenticated user's visible menu.
export function resolveRoute(path,views,sections) {
  const pathname=path.replace(/^#\//,'/erp/');
  const match=matchPath('/erp/:screen/:part?',pathname);
  let key;
  try { key=decodeURIComponent(match?.params.screen||''); } catch { key=''; }
  const view=views.includes(key)?key:'home';
  const part=match?.params.part??'';
  const section=view==='backups' && sections.includes(part)?part:'overview';
  const id=records.has(view) && identifier.test(part)?part:null;
  const floor=view==='shop-floor' && floorTabs.includes(part)?part:null;
  const stock=view==='stock' && ['requests','lots','semi','warehouses','stocktakes','transfers','units','calibrations','tool-loans','tool-life','locations','instruments','materials','ledger'].includes(part)?part:null;
  const subTabs={'work-orders':['operations'],planning:['chart','sequence','calendar'],maintenance:['status','orders','plans'],external:['ready','gkk','history']};
  const sub=Object.hasOwn(subTabs,view)&&subTabs[view].includes(part)?part:null;
  const suffix=sub||stock||id||floor||(section!=='overview'?section:'');
  return {view,section,id,floor,stock,sub,path:address(view,suffix)};
}
