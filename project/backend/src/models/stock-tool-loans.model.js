import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "tool_loans",
  "model": "ToolLoan",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000300-stock-tools.js",
  "fields": [
    {
      "name": "number",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "user_id",
      "type": "BIGINT",
      "nullable": false
    },
    {
      "name": "issued_at",
      "type": "TIMESTAMPTZ",
      "nullable": false
    },
    {
      "name": "status",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "returned_at",
      "type": "TIMESTAMPTZ",
      "nullable": true
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.ToolLoan??sequelize.define('ToolLoan',{...commonAttributes(),
  number:{type:DataTypes.TEXT,allowNull:false},
  user_id:{type:DataTypes.BIGINT,allowNull:false},
  issued_at:{type:DataTypes.DATE,allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false},
  returned_at:{type:DataTypes.DATE,allowNull:true}
 },{schema:'stock',tableName:'tool_loans',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
