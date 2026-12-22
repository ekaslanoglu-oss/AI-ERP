// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak tanım listesi servisi ve alan ayrıştırıcıları.
import { createDefinitionService,activeReference,text,optional,choice,flag,reference,pattern } from '../../core/definitions.js';
// Tezgâh duruşu (mes, K-126): açık duruşu olan tezgâh pasife alınmaz.
import { buildDowntimeOperations } from '../mes/index.js';
// Girdi hatası.
import { bad } from '../../core/validation.js';
// Ondalık alan: "2,8" veya "2.8" → "2.8" (NUMERIC olarak yazılır); en çok scale basamak, min/max sınırı.
const decimal=(scale,code,{min=0,max=null,positive=false}={})=>({cast:'numeric',parse:value=>{
 const text=typeof value==='number'?String(value):typeof value==='string'?value.trim().replace(',','.'):null;
 if(text===null || !new RegExp(`^[0-9]{1,10}(\\.[0-9]{1,${scale}})?$`).test(text)) throw bad(code);
 const n=Number(text);
 if(n<min || (positive && n<=0) || (max!==null && n>max)) throw bad(code);
 return text;
}});
// Tezgâh grupları (system.machine_groups).
export const buildMachineGroups=db=>createDefinitionService(db,{name:'settings.machine-groups',action:'settings.machine-group',table:'system.machine_groups',
 entityType:'system.machine_groups',from:'system.machine_groups t',order:'t.active DESC,t.code',
 select:`t.id::text AS id,t.code,t.name,t.active,t.version`,
 fields:{code:pattern(/^[A-Z0-9][A-Z0-9-]{0,19}$/,'INVALID_CODE',{upper:true}),name:text(100,'INVALID_NAME')},
 conflicts:{machine_groups_code_unique:'DUPLICATE_CODE'}});
// Makine ve ekipman (system.machines). Grup yalnız tezgâhta (kind = machine) ve etkin olmalı; etkin tezgâhta zorunlu
// (plandaki Tezgâh kutusu makineleri grubun altında listeler). Grubu olmayan eski tezgâh grup verilmeden yalnız pasife alınabilir.
export const buildMachines=db=>createDefinitionService(db,{name:'settings.machines',action:'settings.machine',table:'system.machines',entityType:'system.machines',
 from:'system.machines t LEFT JOIN system.machine_groups g ON g.id=t.machine_group_id',order:'t.active DESC,t.kind,t.code',
 select:`t.id::text AS id,t.code,t.name,t.kind,t.machine_group_id::text AS machine_group_id,g.name AS machine_group_name,t.active,t.version`,
 fields:{code:pattern(/^[A-Z0-9][A-Z0-9/._-]{0,29}$/,'INVALID_CODE',{upper:true}),name:optional(100,'INVALID_NAME'),
  kind:choice(['machine','measuring','other'],'INVALID_KIND'),machine_group_id:reference('INVALID_MACHINE_GROUP')},
 conflicts:{machines_code_unique:'DUPLICATE_CODE'},
 check:async(transaction,values,current)=>{
  if(values.machine_group_id && values.kind!=='machine') throw new HttpError(422,'INVALID_MACHINE_GROUP');
  if(values.kind==='machine' && !values.machine_group_id && values.active!==false) throw new HttpError(422,'MACHINE_GROUP_REQUIRED_FOR_MACHINE');
  await activeReference(transaction,'system.machine_groups',values.machine_group_id,'INVALID_MACHINE_GROUP',{allowInactiveId:current?.machine_group_id});
  // Açık duruşu olan tezgâh pasife alınmaz (K-126): önce duruş kapatılmalı (tablet, ofis veya bakım emri).
  if(current?.active && values.active===false && await buildDowntimeOperations(transaction.sequelize).hasOpen(transaction,current.id)) throw new HttpError(409,'MACHINE_HAS_OPEN_DOWNTIME');
 }});
// Neden listeleri (K-117; PDF Bölüm 4 "definitions"): duruş nedeni (arıza bakım emrinde) ve hurda / uygunsuzluk nedeni (UYG kararında). Kod + ad.
const reasonList=(key,table,action)=>db=>createDefinitionService(db,{name:'settings.'+key,action:'settings.'+action,table,entityType:table,from:table+' t',
 order:'t.active DESC,t.code',select:'t.id::text AS id,t.code,t.name,t.active,t.version',
 fields:{code:pattern(/^[A-Z0-9][A-Z0-9-]{0,19}$/,'INVALID_CODE',{upper:true}),name:text(100,'INVALID_NAME')},
 conflicts:{[table.split('.')[1]+'_code_unique']:'DUPLICATE_CODE'}});
// Duruş nedeni (K-126 ile genişledi): kod + ad + kategori (planlı / plansız; OEE kullanılabilirliği) + açıklama zorunlu mu (ör. Diğer).
// Sistem nedenleri (system_role: ARIZA → breakdown, BAKIM → maintenance) bakım emrinin duruşunda kullanılır: silinmez, pasife alınmaz,
// kodu ve kategorisi değişmez; adı değişebilir. Eski istemci kategori göndermezse plansız, açıklama zorunluluğu göndermezse hayır sayılır.
const withDefault=(field,fallback)=>({...field,parse:value=>field.parse(value===undefined?fallback:value)});
export const buildDowntimeReasons=db=>createDefinitionService(db,{name:'settings.downtime-reasons',action:'settings.downtime-reason',table:'system.downtime_reasons',
 entityType:'system.downtime_reasons',from:'system.downtime_reasons t',order:`t.active DESC,array_position(ARRAY['unplanned','planned'],t.category),t.system_role IS NULL,t.code`,
 select:'t.id::text AS id,t.code,t.name,t.category,t.note_required,t.system_role,t.active,t.version',
 fields:{code:pattern(/^[A-Z0-9][A-Z0-9-]{0,19}$/,'INVALID_CODE',{upper:true}),name:text(100,'INVALID_NAME'),
  category:withDefault(choice(['planned','unplanned'],'INVALID_CATEGORY'),'unplanned'),note_required:withDefault(flag('INVALID_NOTE_REQUIRED'),false)},
 conflicts:{downtime_reasons_code_unique:'DUPLICATE_CODE'},
 check:async(_transaction,values,current)=>{
  if(current?.system_role && (values.code!==current.code || values.category!==current.category || values.active===false)) throw new HttpError(422,'SYSTEM_DEFINITION');
 },
 removable:async(_transaction,current)=>{if(current.system_role) throw new HttpError(422,'SYSTEM_DEFINITION');}});
export const buildScrapReasons=reasonList('scrap-reasons','system.scrap_reasons','scrap-reason');
// Malzeme fiyat listesi (sales.material_prices, K-098): ad (cinsi), standart, yoğunluk (g/cm³), kg fiyatı (TL). Teklifte malzeme maliyeti ölçüden hesaplanır.
export const buildMaterialPrices=db=>createDefinitionService(db,{name:'settings.material-prices',action:'settings.material-price',table:'sales.material_prices',
 entityType:'sales.material_prices',from:'sales.material_prices t',order:'t.active DESC,lower(t.name)',
 select:`t.id::text AS id,t.name,t.standard,trim_scale(t.density)::text AS density,trim_scale(t.kg_price)::text AS kg_price,t.active,t.version`,
 fields:{name:text(100,'INVALID_NAME'),standard:optional(100,'INVALID_STANDARD'),density:decimal(4,'INVALID_DENSITY',{positive:true,max:30}),
  kg_price:decimal(4,'INVALID_PRICE')},
 conflicts:{material_prices_name_unique:'DUPLICATE_NAME'}});
// İşlem türleri (production.operation_types). Sistem türlerinin kodu değişmez (şablonlar kodla bulur).
export const buildOperationTypes=db=>createDefinitionService(db,{name:'settings.operation-types',action:'settings.operation-type',table:'production.operation_types',
 entityType:'production.operation_types',from:'production.operation_types t',
 order:`t.active DESC,array_position(ARRAY['lifecycle','machining','manual','inspection'],t.category),lower(t.name)`,
 select:`t.id::text AS id,t.code,t.name,t.category,t.requires_machine_group,t.in_house_allowed,t.subcontract_allowed,t.measurable,t.active,t.version`,
 fields:{name:text(100,'INVALID_NAME'),category:choice(['lifecycle','machining','manual','inspection'],'INVALID_CATEGORY'),
  requires_machine_group:flag('INVALID_REQUIRES_MACHINE_GROUP'),
  // Yapılış (K-058): iş emri işlem sırasında tür yalnız işaretli yapılış şekillerinde listelenir.
  in_house_allowed:flag('INVALID_EXECUTION_FLAGS'),subcontract_allowed:flag('INVALID_EXECUTION_FLAGS'),
  // Ölçü alınır (K-073): yalnız talaşlı ve kontrol türlerinde anlamlıdır; kapalıysa planda ölçü tanımlanmaz (ör. Görsel kontrol).
  measurable:flag('INVALID_MEASURABLE')},
 conflicts:{operation_types_name_unique:'DUPLICATE_NAME'},
 check:async(_transaction,values,current)=>{
  // Sistem türünün kategorisi değişmez (ör. "Son kontrol" kontrol türü kalır).
  if(current?.code && current.category!==values.category) throw new HttpError(422,'READ_ONLY_FIELD');
  // En az bir yapılış şekli işaretli olmalı.
  if(!values.in_house_allowed && !values.subcontract_allowed) throw new HttpError(422,'EXECUTION_REQUIRED');
 },
 // Sistem türü (kodlu) silinmez: şablonlar ve atölye kuralları kodla bulur.
 removable:async(_transaction,current)=>{if(current.code) throw new HttpError(422,'SYSTEM_DEFINITION');}});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / tanım listeleri (Adım 10): tezgâh grupları, makine ve ekipman, işlem türleri, malzeme fiyatları (K-098). Ortak kalıp
 * core/definitions.js: liste, ekle, güncelle (pasife alma dahil), kullanılmamış kaydı silme (K-056), audit. Kodlar büyük harfe çevrilir ve tekildir.
 * Sistem işlem türlerinin (code dolu) kodu ve kategorisi değişmez; ad değiştirilebilir, pasife alınabilir.
 * İşlem türünün yapılış işaretleri (içeride / fason, K-058) iş emri işlem sırasındaki listeyi belirler.
 * 'Ölçü alınır' işareti (K-073) kapalı türde iş emri planında ölçü tanımlanmaz (ör. Görsel kontrol).
 */
