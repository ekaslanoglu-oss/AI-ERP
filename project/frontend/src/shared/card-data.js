export const emptyParty=()=>({kind:'company',legal_name:'',country_code:'TR',tax_id:'',tax_office:'',addresses:[],contacts:[]});
const text=value=>value?.trim()||null;
const identity=row=>row.id?{id:row.id}:{};
export function partyBody(row){
 return {
  ...(row.id?{version:row.version,active:row.active}:{}),
  kind:row.kind,legal_name:row.legal_name.trim(),country_code:row.country_code.trim().toUpperCase(),
  tax_id:text(row.tax_id),tax_office:text(row.tax_office),
  addresses:row.addresses.map(a=>({...identity(a),kind:a.kind,address:a.address.trim(),city:a.city.trim(),country_code:a.country_code.trim().toUpperCase()})),
  contacts:row.contacts.map(c=>({...identity(c),name:c.name.trim(),phone:text(c.phone),email:text(c.email)}))
 };
}
export const partBody=row=>({version:row.version,name:text(row.name),material_grade:text(row.material_grade),material_size:text(row.material_size),active:row.active,...(row.is_critical===undefined?{}:{is_critical:row.is_critical})});
export function cardQuery(filters,offset){
 const params=new URLSearchParams({limit:'25',offset:String(offset)});
 for(const [key,value] of Object.entries(filters)) if(value.trim())params.set(key,value.trim());
 return '?'+params;
}
