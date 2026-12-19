/** UYGULANDI: quality.column_mappings Model.init eşdeğeri. Tabloyu yalnız migration 20261219000300-column-mappings.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// CMM rapor sütun eşleme şablonu (K-120): rapor biçimi başına; rapor tarayıcıda okunur, sunucuya gitmez.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "column_mappings",
  "model": "ColumnMapping",
  "purpose": "CMM rapor sütun eşleme şablonu: ayırıcı, ondalık, başlık satırı, balon no ve değer sütunu, balon öneki",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"name","type":"text","nullable":false},{"name":"software","type":"text","nullable":true},{"name":"delimiter","type":"text","nullable":false},
    {"name":"decimal_separator","type":"text","nullable":false},{"name":"header_row","type":"integer","nullable":true},{"name":"balloon_column","type":"text","nullable":false},
    {"name":"value_column","type":"text","nullable":false},{"name":"balloon_prefix","type":"text","nullable":true},{"name":"notes","type":"text","nullable":true},
    {"name":"active","type":"boolean","nullable":false}
  ],
  "relations": [],
  "constraints": ["ad tekil (büyük/küçük harf farkı sayılmaz)","başlık satırı yoksa sütun numarası 1–99"],
  "source": "K-120",
  "modelPath": "backend/src/models/quality-column-mappings.model.js",
  "ownerModules": ["quality"],
  "migration": "20261219000300-column-mappings.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ColumnMapping) return sequelize.models.ColumnMapping;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull});
 return sequelize.define('ColumnMapping',{...commonAttributes(),
  name:t(false),software:t(true),delimiter:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['auto','tab','semicolon','comma']]}},
  decimal_separator:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['dot','comma']]}},header_row:{type:DataTypes.INTEGER,allowNull:true},
  balloon_column:t(false),value_column:t(false),balloon_prefix:t(true),notes:t(true),active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'quality',tableName:'column_mappings',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
