/** UYGULANDI: purchasing.order_requirements Model.init eşdeğeri. Tabloyu yalnız migration 20261226000600-purchase-quality-requirements oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Satın alma siparişine kopyalanan kalite şartı; liste değişse de sipariş değişmez (K-144)
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "order_requirements",
  "model": "OrderRequirement",
  "purpose": "Satın alma siparişine kopyalanan kalite şartı; liste değişse de sipariş değişmez (K-144)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "order_id", "type": "bigint", "nullable": false},
    {"name": "requirement_id", "type": "bigint", "nullable": false},
    {"name": "sort_order", "type": "int", "nullable": false},
    {"name": "name", "type": "text", "nullable": false},
    {"name": "line_kinds", "type": "text[]", "nullable": false},
    {"name": "certificate_required", "type": "boolean", "nullable": false},
    {"name": "form_row", "type": "int", "nullable": true}
  ],
  "relations": [
    {"field": "order_id", "target": "purchasing.orders", "onDelete": "RESTRICT"},
    {"field": "requirement_id", "target": "purchasing.quality_requirements", "onDelete": "RESTRICT"}
  ],
  "constraints": ["UNIQUE (order_id, requirement_id)", "UNIQUE (order_id, sort_order)"],
  "source": "K-144",
  "migration": "20261226000600-purchase-quality-requirements.js",
  "modelPath": "backend/src/models/purchasing-order-requirements.model.js",
  "ownerModules": ["purchasing"]
});
export function defineModel(sequelize) {
 if(sequelize.models.OrderRequirement) return sequelize.models.OrderRequirement;
 return sequelize.define('OrderRequirement',{...commonAttributes(),
  order_id:{type:DataTypes.BIGINT,allowNull:false},requirement_id:{type:DataTypes.BIGINT,allowNull:false},sort_order:{type:DataTypes.INTEGER,allowNull:false,validate:{min:1,max:50}},
  name:{type:DataTypes.TEXT,allowNull:false},line_kinds:{type:DataTypes.ARRAY(DataTypes.TEXT),allowNull:false},
  certificate_required:{type:DataTypes.BOOLEAN,allowNull:false},form_row:{type:DataTypes.SMALLINT,allowNull:true,validate:{min:1,max:12}},
 },{sequelize,schema:'purchasing',tableName:'order_requirements',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
