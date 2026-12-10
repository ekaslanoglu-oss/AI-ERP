import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "transfers",
  "model": "StockTransfer",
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
      "name": "from_warehouse_id",
      "type": "BIGINT REFERENCES stock.warehouses(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "to_warehouse_id",
      "type": "BIGINT REFERENCES stock.warehouses(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "dispatched_at",
      "type": "TIMESTAMPTZ",
      "nullable": true
    },
    {
      "name": "dispatched_by",
      "type": "BIGINT REFERENCES system.users(id) ON DELETE RESTRICT",
      "nullable": true
    },
    {
      "name": "received_at",
      "type": "TIMESTAMPTZ",
      "nullable": true
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.StockTransfer??sequelize.define('StockTransfer',{...commonAttributes(),
  number:{type:DataTypes.TEXT,allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false},
  from_warehouse_id:{type:DataTypes.BIGINT,allowNull:false},
  to_warehouse_id:{type:DataTypes.BIGINT,allowNull:false},
  dispatched_at:{type:DataTypes.DATE,allowNull:true},
  dispatched_by:{type:DataTypes.BIGINT,allowNull:true},
  received_at:{type:DataTypes.DATE,allowNull:true},
 },{schema:'stock',tableName:'transfers',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
