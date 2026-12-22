/** UYGULANDI: quality.cmm_programs Model.init eşdeğeri. Tabloyu yalnız migration 20261219000200-cmm-programs.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
// CMM programı (K-119): parça revizyonuna bağlı; onay yok, aynı adla yeni revizyon eskisini geçersiz yapar. Dosya yüklenmez, yeri yazılır.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "cmm_programs",
  "model": "CmmProgram",
  "purpose": "Revizyonlu CMM programı: parça revizyonu, program adı ve revizyonu, yazılım, dosyanın yeri, yazan personel, geçerli / geçersiz",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"part_revision_id","type":"bigint","nullable":false},{"name":"program_name","type":"text","nullable":false},{"name":"program_revision","type":"text","nullable":false},
    {"name":"software","type":"text","nullable":true},{"name":"location","type":"text","nullable":false},{"name":"programmer_staff_id","type":"bigint","nullable":false},
    {"name":"notes","type":"text","nullable":true},{"name":"status","type":"text","nullable":false},{"name":"obsoleted_at","type":"timestamptz","nullable":true},
    {"name":"obsoleted_by","type":"bigint","nullable":true},{"name":"obsolete_reason","type":"text","nullable":true},{"name":"superseded_by_id","type":"bigint","nullable":true}
  ],
  "relations": [
    {"field":"part_revision_id","target":"production.part_revisions","onDelete":"RESTRICT"},
    {"field":"programmer_staff_id","target":"system.staff","onDelete":"RESTRICT"},
    {"field":"superseded_by_id","target":"quality.cmm_programs","onDelete":"RESTRICT"}
  ],
  "constraints": ["(part_revision_id, ad, revizyon) tekil","aynı adla tek geçerli program","geçersiz bilgisi durumla birlikte"],
  "source": "K-119",
  "modelPath": "backend/src/models/quality-cmm-programs.model.js",
  "ownerModules": ["quality"],
  "migration": "20261219000200-cmm-programs.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.CmmProgram) return sequelize.models.CmmProgram;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true});
 return sequelize.define('CmmProgram',{...commonAttributes(),
  part_revision_id:idField('part_revision_id'),program_name:t(false),program_revision:t(false),software:t(true),location:t(false),
  programmer_staff_id:idField('programmer_staff_id'),notes:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'active',validate:{isIn:[['active','obsolete']]}},
  obsoleted_at:{type:DataTypes.DATE,allowNull:true},obsoleted_by:id('obsoleted_by'),obsolete_reason:t(true),superseded_by_id:id('superseded_by_id'),
 },{sequelize,schema:'quality',tableName:'cmm_programs',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
