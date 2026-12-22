/** UYGULANDI: system.downtime_reasons Model.init eşdeğeri. Tabloyu yalnız migration 20261218000600-skills-reasons.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Duruş nedeni listesi (arıza bakım emrinde seçilir, K-117)
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "downtime_reasons",
  "model": "DowntimeReasons",
  "purpose": "Duruş nedeni listesi (arıza bakım emrinde seçilir, K-117)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [{"name":"code","type":"text","nullable":false},{"name":"name","type":"text","nullable":false},{"name":"active","type":"boolean","nullable":false},
   {"name":"category","type":"text","nullable":false},{"name":"note_required","type":"boolean","nullable":false},{"name":"system_role","type":"text","nullable":true}],
  "relations": [],
  "constraints": ["UNIQUE (code)","system_role tekil (breakdown / maintenance)"],
  "source": "K-117, K-126 (migration 20261222000400: kategori, açıklama zorunluluğu, sistem rolü; tezgâh duruşu mes.downtime_logs)",
  "modelPath": "backend/src/models/system-downtime-reasons.model.js",
  "ownerModules": ["settings"],
  "migration": "20261218000600-skills-reasons.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.DowntimeReason) return sequelize.models.DowntimeReason;
 return sequelize.define('DowntimeReason',{...commonAttributes(),
  code:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
  // K-126: planlı / plansız (OEE kullanılabilirliği), açıklama zorunlu mu (ör. Diğer), sistem rolü (ARIZA: breakdown, BAKIM: maintenance).
  category:{type:DataTypes.TEXT,allowNull:false,defaultValue:'unplanned',validate:{isIn:[['planned','unplanned']]}},
  note_required:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  system_role:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['breakdown','maintenance']]}},
 },{sequelize,schema:'system',tableName:'downtime_reasons',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
