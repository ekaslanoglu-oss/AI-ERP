import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "units",
  "model": "StockUnit",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000300-stock-tools.js",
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
      "name": "dimension",
      "type": "TEXT",
      "nullable": false
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.StockUnit??sequelize.define('StockUnit',{...commonAttributes(),
  code:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:false},
  dimension:{type:DataTypes.TEXT,allowNull:false}
 },{schema:'stock',tableName:'units',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
