/** UYGULANDI: quality.scrap_sales Model.init eşdeğeri. Tabloyu yalnız migration 20261222000300-scrap.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
// Hurda satışı (K-125): gün, alıcı, metal, biçim, kilo, isteğe bağlı tutar; silinmez, gerekçeyle iptal.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "scrap_sales",
  "model": "ScrapSale",
  "purpose": "Hurda satışı: gün, alıcı, metal, biçim (talaş / parça), kilo, tutar, belge no",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},{"name":"sold_on","type":"date","nullable":false},{"name":"buyer","type":"text","nullable":false},
    {"name":"material","type":"text","nullable":false},{"name":"form","type":"text","nullable":false},{"name":"weight_kg","type":"decimal","nullable":false},
    {"name":"amount","type":"decimal","nullable":true},{"name":"currency","type":"text","nullable":true},{"name":"document_no","type":"text","nullable":true},
    {"name":"note","type":"text","nullable":true},{"name":"status","type":"text","nullable":false},{"name":"cancelled_at","type":"timestamptz","nullable":true},
    {"name":"cancel_reason","type":"text","nullable":true}
  ],
  "relations": [{"field":"cancelled_by","target":"system.users","nullable":true,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["number tekil (HST-YYYY-NNNN)","tutar ve para birimi birlikte","iptal bilgisi durumla birlikte"],
  "source": "K-125",
  "modelPath": "backend/src/models/quality-scrap-sales.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000300-scrap.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ScrapSale) return sequelize.models.ScrapSale;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull});
 return sequelize.define('ScrapSale',{...commonAttributes(),
  number:t(false),sold_on:{type:DataTypes.DATEONLY,allowNull:false},buyer:t(false),
  material:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['aluminum','steel','stainless','titanium','copper_brass','other']]}},
  form:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['chips','pieces','mixed']]}},weight_kg:{type:DataTypes.DECIMAL(12,3),allowNull:false},
  amount:{type:DataTypes.DECIMAL(14,2),allowNull:true},currency:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['TRY','USD','EUR']]}},document_no:t(true),note:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'recorded',validate:{isIn:[['recorded','cancelled']]}},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},cancelled_by:{...idField('cancelled_by'),allowNull:true},cancel_reason:t(true),
 },{sequelize,schema:'quality',tableName:'scrap_sales',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
