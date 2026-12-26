import { CriticalPart } from '../../../shared/critical.jsx';
import RevisionHistory from './part-revisions.page.jsx';
import {CardDirectory,Field,bind} from '../../../shared/card-directory.jsx';
import {partBody} from '../../../shared/card-data.js';
import {PRODUCTION_PERMISSIONS as P,can} from '../permissions.js';

const revisions=row=>row.revisions.map(r=>r.revision||'Revizyonsuz').join(', ');
function PartForm({row,change}){
 const field=key=>bind(row,change,key);
 return <>
  <div><h3 className="break-all text-lg font-bold">{row.part_no}</h3>
   <p>{row.customer.code} · {row.customer.name}</p>
   <p className="mt-2 text-sm">Resim revizyonları · {revisions(row)||'—'}</p></div>
  <Field label="Parça adı" maxLength={500} {...field('name')}/>
  <div className="grid gap-4 sm:grid-cols-2">
   <Field label="Malzeme cinsi" maxLength={100} {...field('material_grade')}/>
   <Field label="Ham ölçü" maxLength={100} {...field('material_size')}/>
  </div>
  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.is_critical===true} onChange={e=>change({...row,is_critical:e.target.checked})}/>Kritik parça (iş emrinde, atölyede ve sevkiyatta kırmızı etiketle görünür)</label>
  <p className="text-sm text-[var(--muted)]">Malzeme bilgileri sonraki siparişlerde öneri olarak kullanılır. Kayıtlı sipariş kalemleri değişmez.</p>
 </>;
}
export default function PartsPage({user,initialId=null,onSessionExpired}){
 if(!can(user,P.partsRead))return null;
 return <CardDirectory title="Parça kartları" label="Parça kartı" base="/production/parts" initialId={initialId} onSessionExpired={onSessionExpired}
  description="Parça kartları sipariş onaylandığında otomatik açılır." placeholder="Parça no, ad veya müşteri"
  columns={[['Parça no',r=><>{r.part_no}<CriticalPart show={r.is_critical}/></>],['Parça adı',r=>r.name],['Müşteri',r=>r.customer.code+' · '+r.customer.name],['Revizyon',revisions],['Malzeme',r=>r.material_grade]]}
  canUpdate={can(user,P.partsUpdate)} Form={PartForm} History={RevisionHistory} serialize={partBody}/>;
}
