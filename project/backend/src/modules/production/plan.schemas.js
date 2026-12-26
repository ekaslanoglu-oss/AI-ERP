// Ortak girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,booleanValue,onlyQuery,bodyId,keyFlags } from '../../core/validation.js';
// Sabit listeler.
// Şablon türleri (yalnız "Şablonu uygula" seçimi; iş emrine kaydedilmez, K-069).
export const METHODS=Object.freeze(['purchase','in_house','subcontract']);
// Adım yapılışı (K-069): Hazır alım, İmalat (in_house), Dış proses, Fason.
export const EXECUTIONS=Object.freeze(['purchase','in_house','subcontract','external_process']);
export const MAX_OPERATIONS=60, MAX_SUB_OPERATIONS=20, MAX_CHARACTERISTICS=100;
export const CHARACTERISTIC_KINDS=Object.freeze(['variable','attribute']);
const ID=/^[1-9][0-9]{0,17}$/;
// İsteğe bağlı kimlik.
const optionalId=(value,code)=>{
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !ID.test(value)) throw bad(code);
 return value;
};
// İsteğe bağlı ondalık (string): ölçeğe ve üst sınıra göre; float kabul edilmez.
function optionalDecimal(value,{scale,max=null,positive=false},code) {
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !new RegExp(`^[0-9]{1,12}(\\.[0-9]{1,${scale}})?$`).test(value.trim())) throw bad(code);
 const text=value.trim(), number=Number(text);
 if((positive && number<=0) || (max!==null && number>max)) throw bad(code);
 return text;
}
// İsteğe bağlı takvim günü.
function optionalDate(value,code) {
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) throw bad(code);
 const [y,m,d]=value.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d));
 if(y<2000 || y>2999 || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw bad(code);
 return value;
}
// Talaşlı imalat operasyon föyü.
function sheetValue(sheet) {
 if(sheet===undefined || sheet===null) return null;
 plainBody(sheet,['sequence_label','fixture_no','vise_no','cam_program_no','cam_program_revision','cycle_minutes','setup_minutes','raw_material_size','measurement_ratio','notes','sub_operations','tools']);
 // Takım listesi (K-086): stok kartından kesici takım / tutucu, adet (1–999), kısa not; en çok 30 satır.
 const tools=sheet.tools??[];
 if(!Array.isArray(tools) || tools.length>30) throw bad('INVALID_TOOLS');
 const subs=sheet.sub_operations??[];
 if(!Array.isArray(subs) || subs.length>MAX_SUB_OPERATIONS) throw bad('INVALID_SHEET');
 return {sequence_label:optionalText(sheet.sequence_label,50,'INVALID_SHEET'),fixture_no:optionalText(sheet.fixture_no,50,'INVALID_SHEET'),
  vise_no:optionalText(sheet.vise_no,50,'INVALID_SHEET'),cam_program_no:optionalText(sheet.cam_program_no,100,'INVALID_SHEET'),
  cam_program_revision:optionalText(sheet.cam_program_revision,30,'INVALID_SHEET'),
  cycle_minutes:optionalDecimal(sheet.cycle_minutes,{scale:2,max:99999999},'INVALID_MINUTES'),setup_minutes:optionalDecimal(sheet.setup_minutes,{scale:2,max:99999999},'INVALID_MINUTES'),
  raw_material_size:optionalText(sheet.raw_material_size,100,'INVALID_SHEET'),measurement_ratio:optionalDecimal(sheet.measurement_ratio,{scale:2,max:100,positive:true},'INVALID_MEASUREMENT_RATIO'),
  notes:sheet.notes===undefined||sheet.notes===null||(typeof sheet.notes==='string'&&!sheet.notes.trim())?null:requiredText(sheet.notes,2000,'INVALID_SHEET',{multiline:true}),
  sub_operations:subs.map(item=>requiredText(item,100,'INVALID_SHEET')),
  tools:tools.map(tool=>{if(!tool||typeof tool!=='object'||Array.isArray(tool)) throw bad('INVALID_TOOLS');
   const quantity=tool.quantity===undefined||tool.quantity===null||tool.quantity===''?1:tool.quantity;
   if(!Number.isInteger(quantity)||quantity<1||quantity>999) throw bad('INVALID_TOOLS');
   return {item_id:bodyId(tool.item_id,'INVALID_TOOLS'),quantity,notes:optionalText(tool.notes,200,'INVALID_TOOLS')};})};
}
// İşaretli ondalık (ölçü değeri, limit): en çok 10 tam + 4 ondalık hane; float kabul edilmez.
export function signedDecimal(value,code) {
 if(typeof value!=='string' || !/^-?[0-9]{1,10}(\.[0-9]{1,4})?$/.test(value.trim())) throw bad(code);
 const text=value.trim();
 return text==='-0'?'0':text;
}
// Ölçülecek karakteristik (K-048): balon no, tanım, tür; değişkende nominal ve alt ≤ üst limit, nitelikte (uygun/uygun değil) değer yok.
function characteristicValue(item) {
 plainBody(item,['balloon_no','description','kind','nominal','lower_limit','upper_limit','unit','instrument','is_key','key_interval']);
 if(!CHARACTERISTIC_KINDS.includes(item.kind)) throw bad('INVALID_CHARACTERISTIC');
 const value={balloon_no:requiredText(item.balloon_no,20,'INVALID_CHARACTERISTIC'),description:optionalText(item.description,200,'INVALID_CHARACTERISTIC'),kind:item.kind,
  nominal:null,lower_limit:null,upper_limit:null,unit:optionalText(item.unit,10,'INVALID_CHARACTERISTIC'),instrument:optionalText(item.instrument,50,'INVALID_CHARACTERISTIC'),...keyFlags(item)};
 const empty=v=>v===undefined||v===null||v==='';
 if(item.kind==='attribute') {
  if(!empty(item.nominal)||!empty(item.lower_limit)||!empty(item.upper_limit)) throw bad('INVALID_CHARACTERISTIC');
  return value;
 }
 value.nominal=signedDecimal(item.nominal,'INVALID_LIMITS');value.lower_limit=signedDecimal(item.lower_limit,'INVALID_LIMITS');value.upper_limit=signedDecimal(item.upper_limit,'INVALID_LIMITS');
 if(Number(value.lower_limit)>Number(value.upper_limit)) throw bad('INVALID_LIMITS');
 return value;
}
// İşlem sırası satırı.
function operationValue(item) {
 plainBody(item,['execution','operation_type_id','process_type_id','machine_group_id','machine_id','description','document_no','planned_quantity','notes','process_standard','sheet','characteristics','first_piece_waived','first_articles_join']);
 const characteristics=item.characteristics??[];
 if(!Array.isArray(characteristics) || characteristics.length>MAX_CHARACTERISTICS) throw bad('INVALID_CHARACTERISTIC');
 if(!EXECUTIONS.includes(item.execution)) throw bad('INVALID_OPERATION');
 return {execution:item.execution,operation_type_id:optionalId(item.operation_type_id,'INVALID_OPERATION'),process_type_id:optionalId(item.process_type_id,'INVALID_OPERATION'),
  machine_group_id:optionalId(item.machine_group_id,'INVALID_OPERATION'),machine_id:optionalId(item.machine_id,'INVALID_OPERATION'),
  description:optionalText(item.description,200,'INVALID_OPERATION'),document_no:optionalText(item.document_no,100,'INVALID_OPERATION'),
  // Dış proseste uygulanacak standart (K-070); yalnız dış proses adımında (serviste denetlenir).
  process_standard:optionalText(item.process_standard,200,'INVALID_PROCESS_STANDARD'),
  planned_quantity:optionalDecimal(item.planned_quantity,{scale:4,positive:true},'INVALID_QUANTITY'),
  notes:item.notes===undefined||item.notes===null||(typeof item.notes==='string'&&!item.notes.trim())?null:requiredText(item.notes,1000,'INVALID_OPERATION',{multiline:true}),
  sheet:sheetValue(item.sheet),characteristics:characteristics.map(characteristicValue),
  // İlk parça onayı planda kapatılabilir (K-053); verilmezse açık.
  first_piece_waived:booleanValue(item.first_piece_waived??false,'INVALID_OPERATION'),
  // İlk ürünlerin kafileye katıldığı adım işareti (K-054).
  first_articles_join:booleanValue(item.first_articles_join??false,'INVALID_OPERATION')};
}
// Kapak alanları.
// İmalat yöntemi kapakta yok (K-069): yöntem her adımın yapılışında seçilir.
export const COVER_FIELDS=Object.freeze(['first_article_required','measurement_ratio','cam_revision','cam_archive','design_archive','planned_start_date','target_date',
 'project_manager_id','production_manager_id','quality_manager_id','planning_engineer_id']);
export const STAFF_FIELDS=Object.freeze(['project_manager_id','production_manager_id','quality_manager_id','planning_engineer_id']);
// İş emri planı: kapak + işlem sırasının tam listesi (tam belge). Üretimdeki iş emrinde gerekçe zorunlu (serviste).
export function planInput(body) {
 plainBody(body,['version',...COVER_FIELDS,'operations','reason']);
 if(!Array.isArray(body.operations) || body.operations.length>MAX_OPERATIONS) throw bad('INVALID_OPERATIONS');
 const cover={first_article_required:booleanValue(body.first_article_required??false,'INVALID_FIRST_ARTICLE'),
  measurement_ratio:optionalDecimal(body.measurement_ratio,{scale:2,max:100,positive:true},'INVALID_MEASUREMENT_RATIO'),
  cam_revision:optionalText(body.cam_revision,30,'INVALID_CAM'),cam_archive:optionalText(body.cam_archive,200,'INVALID_CAM'),design_archive:optionalText(body.design_archive,200,'INVALID_CAM'),
  planned_start_date:optionalDate(body.planned_start_date,'INVALID_DATE'),target_date:optionalDate(body.target_date,'INVALID_DATE')};
 for(const key of STAFF_FIELDS) cover[key]=optionalId(body[key],'INVALID_STAFF');
 const reason=body.reason===undefined||body.reason===null||(typeof body.reason==='string'&&!body.reason.trim())?null:requiredText(body.reason,1000,'INVALID_REASON',{multiline:true});
 return {version:versionValue(body.version),cover,operations:body.operations.map(operationValue),reason};
}
// Üretime açma: malzeme hazır beyanı zorunlu (stok modülüne kadar).
export function releaseInput(body) {
 plainBody(body,['version','material_ready']);
 if(body.material_ready!==true) throw bad('MATERIAL_READY_REQUIRED');
 return {version:versionValue(body.version)};
}
// Şablon sorgusu: source=method (method + first_article), source=previous veya source=routing (parça revizyonunun standart rotası, K-116).
export function templateQuery(query={}) {
 onlyQuery(query,['source','method','first_article','source_id']);
 if(query.source_id!==undefined&&query.source!=='previous')throw bad('INVALID_FILTER');
 if(!['method','previous','routing'].includes(query.source)) throw bad('INVALID_FILTER');
 if(query.source==='method' && !METHODS.includes(query.method)) throw bad('INVALID_FILTER');
 if(query.first_article!==undefined && !['true','false'].includes(query.first_article)) throw bad('INVALID_FILTER');
 return {...(query.source_id===undefined?{}:{sourceId:bodyId(query.source_id,'INVALID_FILTER')}),source:query.source,method:query.method??null,firstArticle:query.first_article==='true'};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / iş emri planı girdi şeması (Adım 10, K-039…K-043, FRM-10).
 * Plan tam belgedir: kapak alanları, imalat yöntemi ve işlem sırasının tam listesi (her satırda isteğe bağlı talaşlı imalat föyü).
 * Adım 11: talaşlı ve kontrol adımlarında ölçülecek karakteristikler (balon no, nominal, alt/üst limit veya uygun/uygun değil).
 * Süreler dakika (string ondalık, 2 hane), ölçüm aralığı % (0 < x ≤ 100). Tür, tezgâh, makine ve personel kimliklerinin varlığı,
 * etkinliği ve yönteme uygunluğu serviste (DB ile) denetlenir.
 */
