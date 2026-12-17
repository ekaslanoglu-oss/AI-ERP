import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "warehouses",
  "model": "StockWarehouse",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000200-stock-documents.js",
  "fields": [
    {
      "name": "code",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "name",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "allow_negative",
      "type": "BOOLEAN",
      "nullable": false
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.StockWarehouse??sequelize.define('StockWarehouse',{...commonAttributes(),
  code:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:false},
  allow_negative:{type:DataTypes.BOOLEAN,allowNull:false},
 },{schema:'stock',tableName:'warehouses',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
