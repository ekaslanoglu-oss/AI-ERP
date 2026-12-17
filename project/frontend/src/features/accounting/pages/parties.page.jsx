import {taxProps} from '../../../lib/tax-input.js';
import {CardDirectory,Field,bind,secondary} from '../../../shared/card-directory.jsx';
import {emptyParty,partyBody} from '../../../shared/card-data.js';

const kinds={company:'Şirket',individual:'Şahıs'};
const addressKinds={billing:'Fatura',shipping:'Sevk',other:'Diğer'};
const country={label:'Ülke kodu',required:true,maxLength:2,pattern:'[a-zA-Z]{2}',placeholder:'TR'};
const choices=values=>Object.entries(values).map(([key,name])=><option value={key} key={key}>{name}</option>);

function Children({row,change,editable,group}){
 const address=group==='addresses',items=row[group];
 const add=()=>change({...row,[group]:[...items,address?
  {kind:'billing',address:'',city:'',country_code:row.country_code}:{name:'',email:'',phone:''}]});
 function remove(index){
  if(items[index].id&&!window.confirm('Satır, kart kaydedildiğinde kaldırılacak. Devam edilsin mi?'))return;
  change({...row,[group]:items.filter((_,i)=>i!==index)});
 }
 return <section className="space-y-3">
  <div className="flex items-center justify-between"><h3 className="font-bold">{address?'Adresler':'Yetkililer'} ({items.length})</h3>
   {editable&&<button type="button" className={secondary} onClick={add} disabled={items.length>=20}>{address?'+ Adres':'+ Yetkili'}</button>}
  </div>
  {items.map((item,index)=>{
   const set=value=>change({...row,[group]:items.map((old,i)=>index===i?value:old)});
   const field=key=>bind(item,set,key);
   return <div key={item.id??'new-'+index} className="grid gap-3 rounded-xl border border-[var(--line)] p-3 sm:grid-cols-3">
    {address?<><Field label="Adres türü"><select className="field" {...field('kind')}>{choices(addressKinds)}</select></Field>
     <Field label="Şehir" required maxLength={100} {...field('city')}/><Field {...country} {...field('country_code')}/>
     <div className="sm:col-span-3"><Field label="Açık adres"><textarea required maxLength={500} className="field" {...field('address')}/></Field></div>
    </>:<><Field label="Ad soyad" required maxLength={120} {...field('name')}/>
     <Field label="E-posta" type="email" maxLength={254} {...field('email')}/>
     <Field label="Telefon" type="tel" minLength={3} maxLength={30} {...field('phone')}/></>}
    {editable&&<button className="justify-self-start text-sm underline" type="button" onClick={()=>remove(index)}>Satırı kaldır</button>}
   </div>;
  })}
 </section>;
}

function PartyForm({row,change,editable}){
 const field=key=>bind(row,change,key);
 const company=row.kind==='company',turkey=row.country_code.toUpperCase()==='TR';
 return <>
  <p className="text-sm text-[var(--muted)]">Bu kart ortak cari bilgilerini içerir. Değişiklikler bağlı müşteri ve tedarikçi kayıtlarına da yansır.</p>
  <div className="grid gap-4 sm:grid-cols-2">
   <Field label="Cari türü"><select className="field" {...field('kind')}>{choices(kinds)}</select></Field>
   <Field {...country} {...field('country_code')}/>
   <Field label={company?'Ticari unvan':'Ad soyad'} required maxLength={200} {...field('legal_name')}/>
   <Field label="Vergi dairesi" maxLength={100} {...field('tax_office')}/>
   <Field label={turkey?(company?'VKN (10 hane)':'TCKN (11 hane)'):'Vergi numarası'} {...taxProps(row,field('tax_id'))}/>
  </div>
  <Children {...{row,change,editable}} group="addresses"/>
  <Children {...{row,change,editable}} group="contacts"/>
 </>;
}
export default function PartiesPage({user,onSessionExpired}){
 if(!user.permissions.includes('accounting.parties.read'))return null;
 return <CardDirectory title="Cari kartlar" label="Cari kartı" base="/accounting/parties" onSessionExpired={onSessionExpired}
  description="Ortak ticari kimlik, adresler ve yetkili kişiler" placeholder="Unvan veya vergi numarası"
  columns={[['Unvan / ad',p=>p.legal_name],['Tür',p=>kinds[p.kind]],['Ülke',p=>p.country_code==='TR'?'Türkiye':p.country_code],['Vergi no',p=>p.kind==='company'?p.tax_id:null]]}
  canUpdate={user.permissions.includes('accounting.parties.update')} create={user.permissions.includes('accounting.parties.create')?emptyParty:null}
  extraFilter={(filters,set)=><Field label="Cari türü"><select className="field" {...bind(filters,set,'kind')}><option value="">Tümü</option>{choices(kinds)}</select></Field>}
  Form={PartyForm} serialize={partyBody}/>;
}
