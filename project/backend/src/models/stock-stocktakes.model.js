import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "stocktakes",
  "model": "Stocktake",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000200-stock-documents.js",
  "fields": [
    {
      "name": "number",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "status",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "warehouse_id",
      "type": "BIGINT REFERENCES stock.warehouses(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "counted_at",
      "type": "TIMESTAMPTZ",
      "nullable": true
    },
    {
      "name": "counted_by",
      "type": "BIGINT REFERENCES system.users(id) ON DELETE RESTRICT",
      "nullable": true
    },
    {
      "name": "approved_at",
      "type": "TIMESTAMPTZ",
      "nullable": true
    },
    {
      "name": "reason",
      "type": "TEXT",
      "nullable": true
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.Stocktake??sequelize.define('Stocktake',{...commonAttributes(),
  number:{type:DataTypes.TEXT,allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false},
  warehouse_id:{type:DataTypes.BIGINT,allowNull:false},
  counted_at:{type:DataTypes.DATE,allowNull:true},
  counted_by:{type:DataTypes.BIGINT,allowNull:true},
  approved_at:{type:DataTypes.DATE,allowNull:true},
  reason:{type:DataTypes.TEXT,allowNull:true},
 },{schema:'stock',tableName:'stocktakes',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
