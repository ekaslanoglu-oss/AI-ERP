import {DataTypes} from 'sequelize';
import {commonAttributes} from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "stock",
  "table": "stocktake_lines",
  "model": "StocktakeLine",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "migration": "20261214000200-stock-documents.js",
  "fields": [
    {
      "name": "stocktake_id",
      "type": "BIGINT REFERENCES stock.stocktakes(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "item_id",
      "type": "BIGINT REFERENCES stock.items(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "lot_id",
      "type": "BIGINT REFERENCES stock.lots(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "location_id",
      "type": "BIGINT REFERENCES stock.locations(id) ON DELETE RESTRICT",
      "nullable": false
    },
    {
      "name": "system_qty",
      "type": "NUMERIC(18,4)",
      "nullable": false
    },
    {
      "name": "counted_qty",
      "type": "NUMERIC(18,4)",
      "nullable": true
    },
    {
      "name": "movement_id",
      "type": "BIGINT REFERENCES stock.movements(id) ON DELETE RESTRICT",
      "nullable": true
    }
  ]
});
export function defineModel(sequelize){
 return sequelize.models.StocktakeLine??sequelize.define('StocktakeLine',{...commonAttributes(),
  stocktake_id:{type:DataTypes.BIGINT,allowNull:false},
  item_id:{type:DataTypes.BIGINT,allowNull:false},
  lot_id:{type:DataTypes.BIGINT,allowNull:false},
  location_id:{type:DataTypes.BIGINT,allowNull:false},
  system_qty:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  counted_qty:{type:DataTypes.DECIMAL(18,4),allowNull:true},
  movement_id:{type:DataTypes.BIGINT,allowNull:true},
 },{schema:'stock',tableName:'stocktake_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
