/** UYGULANDI: production.work_orders Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_orders",
  "model": "WorkOrders",
  "purpose": "Sipariş kalemi iş emri (IE-YYYY-NNNN-NNN); bu adımda yalnız açılış",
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
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "is_urgent",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "urgent_note",
      "type": "text",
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
      "field": "order_id",
      "target": "sales.orders",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "order_line_id",
      "target": "sales.order_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_revision_id",
      "target": "production.part_revisions",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE number",
    "Kalem başına tek açık iş emri (WHERE status <> 'cancelled')",
    "Termin ve kafile no sipariş kaleminden okunur",
    "released ve sonrası, priority, split rota adımında"
  ],
  "source": "K-033, K-037; Adım 09",
  "modelPath": "backend/src/models/production-work-orders.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261109000100-orders.js"
});
// WorkOrder modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.WorkOrder) return sequelize.models.WorkOrder;
 return sequelize.define('WorkOrder',{...commonAttributes(),
  order_id:{...idField('order_id')},
  order_line_id:{...idField('order_line_id')},
  part_revision_id:{...idField('part_revision_id')},
  number:{type:DataTypes.TEXT,allowNull:false},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'planned',validate:{isIn:[['planned','cancelled']]}},
  is_urgent:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  urgent_note:{type:DataTypes.TEXT,allowNull:true},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},
  cancelled_by:{...idField('cancelled_by'),allowNull:true},
  cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'work_orders',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
