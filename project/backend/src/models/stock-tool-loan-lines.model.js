import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "tool_loan_lines",
  "model": "ToolLoanLine",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000300-stock-tools.js",
  "fields": [
    {
      "name": "loan_id",
      "type": "BIGINT",
      "nullable": false
    },
    {
      "name": "item_id",
      "type": "BIGINT",
      "nullable": false
    },
    {
      "name": "lot_id",
      "type": "BIGINT",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "DECIMAL",
      "nullable": false
    },
    {
      "name": "return_condition",
      "type": "TEXT",
      "nullable": true
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.ToolLoanLine??sequelize.define('ToolLoanLine',{...commonAttributes(),
  loan_id:{type:DataTypes.BIGINT,allowNull:false},
  item_id:{type:DataTypes.BIGINT,allowNull:false},
  lot_id:{type:DataTypes.BIGINT,allowNull:false},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  return_condition:{type:DataTypes.TEXT,allowNull:true}
 },{schema:'stock',tableName:'tool_loan_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
