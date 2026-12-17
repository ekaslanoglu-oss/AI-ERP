import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "transfer_lines",
  "model": "StockTransferLine",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000200-stock-documents.js",
  "fields": [
    {
      "name": "transfer_id",
      "type": "BIGINT REFERENCES stock.transfers(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "lot_id",
      "type": "BIGINT REFERENCES stock.lots(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "NUMERIC(18,4)",
      "nullable": false
    },
    {
      "name": "from_location_id",
      "type": "BIGINT REFERENCES stock.locations(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "to_location_id",
      "type": "BIGINT REFERENCES stock.locations(id) ON DELETE RESTRICT",
      "nullable": false
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.StockTransferLine??sequelize.define('StockTransferLine',{...commonAttributes(),
  transfer_id:{type:DataTypes.BIGINT,allowNull:false},
  lot_id:{type:DataTypes.BIGINT,allowNull:false},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  from_location_id:{type:DataTypes.BIGINT,allowNull:false},
  to_location_id:{type:DataTypes.BIGINT,allowNull:false},
 },{schema:'stock',tableName:'transfer_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
