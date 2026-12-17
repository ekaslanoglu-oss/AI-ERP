/** UYGULANDI: external.dispatches Model.init eşdeğeri. Tabloyu yalnız migration 20261124000100-suppliers-external-dispatches oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Dış proses / fason gönderim partisi (DP-YYYY-NNNN): iş emri adımı, tedarikçi, adet, gidiş ve beklenen dönüş.
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "dispatches",
  "model": "Dispatches",
  "purpose": "Dış proses / fason gönderim partisi (DP-YYYY-NNNN): iş emri adımı, tedarikçi, adet, gidiş ve beklenen dönüş",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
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
    {"name":"lost_quantity","type":"numeric(18,4)","nullable":false},
    {"name":"loss_reason","type":"text","nullable":true},
    {"name":"loss_by","type":"bigint","nullable":true},
    {
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "work_order_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "operation_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "supplier_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "sent_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "expected_return_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "waybill_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "closed_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "cancelled_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "cancel_reason",
      "type": "text",
      "nullable": true
    },
    {
      "name": "purchase_order_line_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "material_from",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "onDelete": "RESTRICT"
    },
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "onDelete": "RESTRICT"
    },
    {
      "field": "purchase_order_line_id",
      "target": "purchasing.order_lines",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "UNIQUE number",
    "expected_return_on IS NULL OR expected_return_on >= sent_on (migration 20261201000400: isteğe bağlı)",
    "durum ile kapanış/iptal alanları tutarlı (CHECK)"
  ],
  "source": "K-075…K-078; B05; migration 20261124000100-suppliers-external-dispatches",
  "modelPath": "backend/src/models/external-dispatches.model.js",
  "ownerModules": [
    "external"
  ],
  "migration": "20261124000100-suppliers-external-dispatches.js; sipariş kalemi ve malzeme kaynağı: 20261214000300-purchase-order-line-kinds.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Dispatch) return sequelize.models.Dispatch;
 const text=allowNull=>({type:DataTypes.TEXT,allowNull}), id=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('Dispatch',{...commonAttributes(),
  number:text(false),work_order_id:id(false),operation_id:id(false),supplier_id:id(false),quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  sent_on:{type:DataTypes.DATEONLY,allowNull:false},expected_return_on:{type:DataTypes.DATEONLY,allowNull:true},waybill_no:text(true),notes:text(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','closed','cancelled']]}},
  lost_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false,defaultValue:'0'},loss_reason:text(true),loss_by:id(true),
  closed_at:{type:DataTypes.DATE,allowNull:true},cancelled_at:{type:DataTypes.DATE,allowNull:true},cancelled_by:id(true),cancel_reason:text(true),
  purchase_order_line_id:id(true),material_from:{type:DataTypes.TEXT,allowNull:false,defaultValue:'ours',validate:{isIn:[['ours','supplier']]}},
 },{sequelize,schema:'external',tableName:'dispatches',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
