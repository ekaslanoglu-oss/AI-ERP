import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "tool_life_events",
  "model": "ToolLifeEvent",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000300-stock-tools.js",
  "fields": [
    {
      "name": "item_id",
      "type": "BIGINT",
      "nullable": false
    },
    {
      "name": "machine_id",
      "type": "BIGINT",
      "nullable": true
    },
    {
      "name": "kind",
      "type": "TEXT",
      "nullable": false
    },
    {
      "name": "minutes",
      "type": "DECIMAL",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "TIMESTAMPTZ",
      "nullable": false
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.ToolLifeEvent??sequelize.define('ToolLifeEvent',{...commonAttributes(),
  item_id:{type:DataTypes.BIGINT,allowNull:false},
  machine_id:{type:DataTypes.BIGINT,allowNull:true},
  kind:{type:DataTypes.TEXT,allowNull:false},
  minutes:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  occurred_at:{type:DataTypes.DATE,allowNull:false}
 },{schema:'stock',tableName:'tool_life_events',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
