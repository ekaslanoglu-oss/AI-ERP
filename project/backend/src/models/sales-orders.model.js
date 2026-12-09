/** UYGULANDI: sales.orders Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "orders",
  "model": "Orders",
  "purpose": "Müşteri siparişi; müşteri sipariş no (PO) ile tanınır, onayda iş emri numarası alır",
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
    {
      "name": "customer_po",
      "type": "text",
      "nullable": true
    },
    {
      "name": "order_date",
      "type": "date",
      "nullable": false
    },
    {
      "name": "due_date",
      "type": "date",
      "nullable": true
    },
    {
      "name": "original_due_date",
      "type": "date",
      "nullable": true
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "vat_rate",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "delivery_place",
      "type": "text",
      "nullable": true
    },
    {
      "name": "freight_by",
      "type": "text",
      "nullable": true
    },
    {
      "name": "payment_terms",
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
      "name": "work_order_number",
      "type": "text",
      "nullable": true
    },
    {
      "name": "confirmed_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "confirmed_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "time",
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
    }
  ],
  "relations": [
    {
      "field": "customer_id",
      "target": "sales.customers",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "quote_id",
      "target": "sales.quotes",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (customer_id, lower(customer_po)) WHERE status <> 'cancelled'",
    "UNIQUE work_order_number (IE-YYYY-NNNN)",
    "Teklifsiz sipariş yok (quote_id zorunlu)",
    "Onaylıda due_date zorunlu; etkin termin = COALESCE(kalem, sipariş) (migration 20261110000100)"
  ],
  "source": "K-031, K-033; Adım 09",
  "modelPath": "backend/src/models/sales-orders.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261109000100-orders.js"
});
// Order modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Order) return sequelize.models.Order;
 return sequelize.define('Order',{...commonAttributes(),
  customer_id:{...idField('customer_id')},
  quote_id:{...idField('quote_id')},
  // PO sonradan gelebilir (migration 20261208000400, K-105).
  customer_po:{type:DataTypes.TEXT,allowNull:true},
  order_date:{type:DataTypes.DATEONLY,allowNull:false},
  // Sipariş termini (migration 20261110000100); kalem termini boşsa bu geçerlidir.
  due_date:{type:DataTypes.DATEONLY,allowNull:true},
  original_due_date:{type:DataTypes.DATEONLY,allowNull:true},
  currency:{type:DataTypes.TEXT,allowNull:false},
  vat_rate:{type:DataTypes.DECIMAL(5,2),allowNull:false},
  delivery_place:{type:DataTypes.TEXT,allowNull:true},
  freight_by:{type:DataTypes.TEXT,allowNull:true},
  payment_terms:{type:DataTypes.TEXT,allowNull:true},
  notes:{type:DataTypes.TEXT,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','confirmed','completed','cancelled']]}},
  work_order_number:{type:DataTypes.TEXT,allowNull:true},
  confirmed_at:{type:DataTypes.DATE,allowNull:true},
  confirmed_by:{...idField('confirmed_by'),allowNull:true},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},
  cancelled_by:{...idField('cancelled_by'),allowNull:true},
  cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'sales',tableName:'orders',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
