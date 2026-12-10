/** UYGULANDI: stock.calibrations Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
import { DataTypes } from 'sequelize';
// Kalibrasyon kaydı (salt ekleme).
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "calibrations",
  "model": "Calibration",
  "purpose": "Kalibrasyon kaydı",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
  ],
  "fields": [
    {
      "name": "instrument_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "calibrated_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "valid_until",
      "type": "date",
      "nullable": false
    },
    {
      "name": "result",
      "type": "text",
      "nullable": false
    },
    {
      "name": "certificate_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "performed_by",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "instrument_id",
      "target": "stock.instruments",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "Kısıtlar migration'da"
  ],
  "source": "Firma mimari belgesi Bölüm 25; K-084",
  "modelPath": "backend/src/models/stock-calibrations.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Calibration) return sequelize.models.Calibration;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull});
 return sequelize.define('Calibration',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:true},
  instrument_id:{type:DataTypes.BIGINT,allowNull:false},calibrated_on:{type:DataTypes.DATEONLY,allowNull:false},valid_until:{type:DataTypes.DATEONLY,allowNull:false},
  result:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['pass','fail']]}},certificate_no:t(true),performed_by:t(true),notes:t(true),
 },{sequelize,schema:'stock',tableName:'calibrations',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
