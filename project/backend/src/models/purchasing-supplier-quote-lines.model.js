/** UYGULANDI: purchasing.supplier_quote_lines Model.init eşdeğeri. Tabloyu yalnız migration 20261218000100-supplier-quotes oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Tedarikçi teklifi kalemi (K-112).
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_quote_lines",
  "model": "SupplierQuoteLine",
  "purpose": "Tedarikçi teklifi kalemi: tür ve alanlar sipariş kalemiyle aynı (K-111); birim fiyat ve teslim süresi (gün) tedarikçi cevabında girilir, boş = teklif verilmedi (K-112)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "version"
  ],
  "fields": [
    { "name": "quote_id", "type": "bigint", "nullable": false },
    { "name": "line_no", "type": "int", "nullable": false },
    { "name": "kind", "type": "text", "nullable": false },
    { "name": "item_id", "type": "bigint", "nullable": true },
    { "name": "request_id", "type": "bigint", "nullable": true },
    { "name": "work_order_id", "type": "bigint", "nullable": true },
    { "name": "operation_id", "type": "bigint", "nullable": true },
    { "name": "material_from", "type": "text", "nullable": true },
    { "name": "description", "type": "text", "nullable": true },
    { "name": "quantity", "type": "numeric", "nullable": false },
    { "name": "expected_on", "type": "date", "nullable": true },
    { "name": "notes", "type": "text", "nullable": true },
    { "name": "unit_price", "type": "numeric", "nullable": true },
    { "name": "lead_days", "type": "int", "nullable": true }
  ],
  "relations": [
    { "field": "quote_id", "target": "purchasing.supplier_quotes", "onDelete": "RESTRICT" },
    { "field": "item_id", "target": "stock.items", "onDelete": "RESTRICT" },
    { "field": "request_id", "target": "purchasing.requests", "onDelete": "RESTRICT" },
    { "field": "work_order_id", "target": "production.work_orders", "onDelete": "RESTRICT" },
    { "field": "operation_id", "target": "production.work_order_operations", "onDelete": "RESTRICT" }
  ],
  "migration": "20261218000100-supplier-quotes.js",
  "modelPath": "backend/src/models/purchasing-supplier-quote-lines.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.SupplierQuoteLine) return sequelize.models.SupplierQuoteLine;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('SupplierQuoteLine',{...commonAttributes(),
  quote_id:i(false),line_no:{type:DataTypes.INTEGER,allowNull:false,validate:{min:1,max:100}},
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['material','part','subcontract','external_process','service']]}},
  item_id:i(true),request_id:i(true),work_order_id:i(true),operation_id:i(true),
  material_from:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['ours','supplier']]}},description:t(true),
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},expected_on:{type:DataTypes.DATEONLY,allowNull:true},notes:t(true),
  unit_price:{type:DataTypes.DECIMAL(18,4),allowNull:true},lead_days:{type:DataTypes.INTEGER,allowNull:true,validate:{min:0,max:3650}},
 },{sequelize,schema:'purchasing',tableName:'supplier_quote_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
