/** UYGULANDI: stock.instruments Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Ölçüm aleti kartı.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "instruments",
  "model": "Instrument",
  "purpose": "Ölçüm aleti kartı",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "version"
  ],
  "fields": [
    {
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "kind",
      "type": "text",
      "nullable": true
    },
    {
      "name": "serial_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "brand_model",
      "type": "text",
      "nullable": true
    },
    {
      "name": "measuring_range",
      "type": "text",
      "nullable": true
    },
    {
      "name": "resolution",
      "type": "text",
      "nullable": true
    },
    {
      "name": "location",
      "type": "text",
      "nullable": true
    },
    {
      "name": "interval_months",
      "type": "int",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [],
  "constraints": [
    "Kısıtlar migration'da"
  ],
  "source": "Firma mimari belgesi Bölüm 25; K-084",
  "modelPath": "backend/src/models/stock-instruments.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Instrument) return sequelize.models.Instrument;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull});
 return sequelize.define('Instrument',{...commonAttributes(),
  code:t(false),name:t(false),kind:t(true),serial_no:t(true),brand_model:t(true),measuring_range:t(true),resolution:t(true),location:t(true),
  interval_months:{type:DataTypes.INTEGER,allowNull:true},status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'in_use',validate:{isIn:[['in_use','out_of_service','scrapped']]}},notes:t(true),
 },{sequelize,schema:'stock',tableName:'instruments',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
