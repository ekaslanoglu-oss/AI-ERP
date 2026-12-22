/** UYGULANDI: system.scrap_reasons Model.init eşdeğeri. Tabloyu yalnız migration 20261218000600-skills-reasons.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Hurda / uygunsuzluk nedeni listesi (UYG kararında seçilir, K-117)
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "scrap_reasons",
  "model": "ScrapReasons",
  "purpose": "Hurda / uygunsuzluk nedeni listesi (UYG kararında seçilir, K-117)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [{"name":"code","type":"text","nullable":false},{"name":"name","type":"text","nullable":false},{"name":"active","type":"boolean","nullable":false}],
  "relations": [],
  "constraints": ["UNIQUE (code)"],
  "source": "K-117",
  "modelPath": "backend/src/models/system-scrap-reasons.model.js",
  "ownerModules": ["settings"],
  "migration": "20261218000600-skills-reasons.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ScrapReason) return sequelize.models.ScrapReason;
 return sequelize.define('ScrapReason',{...commonAttributes(),
  code:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'system',tableName:'scrap_reasons',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
