/** UYGULANDI: purchasing.supplier_quotes Model.init eşdeğeri. Tabloyu yalnız migration 20261218000100-supplier-quotes oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Tedarikçi teklifi (K-112).
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_quotes",
  "model": "SupplierQuote",
  "purpose": "Tedarikçi teklifi: tedarikçi başına teklif isteği ve cevabı (para birimi, geçerlilik, tedarikçi teklif no); aynı istekle açılanlar group_no ile karşılaştırılır, seçilen teklif SAS siparişine çevrilir (K-112)",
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
    { "name": "number", "type": "text", "nullable": false },
    { "name": "group_no", "type": "text", "nullable": false },
    { "name": "supplier_id", "type": "bigint", "nullable": false },
    { "name": "status", "type": "text", "nullable": false },
    { "name": "notes", "type": "text", "nullable": true },
    { "name": "reply_by", "type": "date", "nullable": true },
    { "name": "requested_on", "type": "date", "nullable": true },
    { "name": "requested_at", "type": "timestamptz", "nullable": true },
    { "name": "requested_by", "type": "bigint", "nullable": true },
    { "name": "currency", "type": "text", "nullable": true },
    { "name": "supplier_reference", "type": "text", "nullable": true },
    { "name": "valid_until", "type": "date", "nullable": true },
    { "name": "payment_terms", "type": "text", "nullable": true },
    { "name": "delivery_terms", "type": "text", "nullable": true },
    { "name": "answered_at", "type": "timestamptz", "nullable": true },
    { "name": "answered_by", "type": "bigint", "nullable": true },
    { "name": "selected_at", "type": "timestamptz", "nullable": true },
    { "name": "selected_by", "type": "bigint", "nullable": true },
    { "name": "order_id", "type": "bigint", "nullable": true },
    { "name": "closed_at", "type": "timestamptz", "nullable": true },
    { "name": "close_reason", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "supplier_id", "target": "purchasing.suppliers", "onDelete": "RESTRICT" },
    { "field": "order_id", "target": "purchasing.orders", "onDelete": "RESTRICT" },
    { "field": "requested_by", "target": "system.users", "onDelete": "RESTRICT" },
    { "field": "answered_by", "target": "system.users", "onDelete": "RESTRICT" },
    { "field": "selected_by", "target": "system.users", "onDelete": "RESTRICT" }
  ],
  "migration": "20261218000100-supplier-quotes.js",
  "modelPath": "backend/src/models/purchasing-supplier-quotes.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.SupplierQuote) return sequelize.models.SupplierQuote;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), day=allowNull=>({type:DataTypes.DATEONLY,allowNull}), at=allowNull=>({type:DataTypes.DATE,allowNull});
 return sequelize.define('SupplierQuote',{...commonAttributes(),
  number:t(false),group_no:t(false),supplier_id:i(false),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','requested','answered','selected','not_selected','cancelled']]}},
  notes:t(true),reply_by:day(true),requested_on:day(true),requested_at:at(true),requested_by:i(true),
  currency:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['TRY','USD','EUR']]}},supplier_reference:t(true),valid_until:day(true),payment_terms:t(true),delivery_terms:t(true),
  answered_at:at(true),answered_by:i(true),selected_at:at(true),selected_by:i(true),order_id:i(true),closed_at:at(true),close_reason:t(true),
 },{sequelize,schema:'purchasing',tableName:'supplier_quotes',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
