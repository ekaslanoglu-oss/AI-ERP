/** UYGULANDI: sales.order_lines Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur; malzeme standardı 20261119000300; müşteri muayenesi şartı 20261221000100 (K-122). */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "order_lines",
  "model": "OrderLines",
  "purpose": "Sipariş kalemi: teklif kaleminden gelir; termin, kafile no, malzeme",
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
      "name": "line_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "part_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": true
    },
    {
      "name": "drawing_revision",
      "type": "text",
      "nullable": true
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "unit_price",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "original_due_date",
      "type": "date",
      "nullable": true
    },
    {
      "name": "due_date",
      "type": "date",
      "nullable": true
    },
    {
      "name": "lot_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_grade",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_size",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_standard",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_standard",
      "type": "text",
      "nullable": true
    },
    {
      "name": "customer_inspection_required",
      "type": "boolean",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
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
      "field": "quote_line_id",
      "target": "sales.quote_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_id",
      "target": "production.parts",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_revision_id",
      "target": "production.part_revisions",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (order_id, line_no) DEFERRABLE",
    "quantity > 0",
    "part_id ve part_revision_id onayda birlikte dolar",
    "due_date isteğe bağlı: boşsa sipariş termini geçerli (20261110000100)",
    "delivered_qty sevkiyat adımında"
  ],
  "source": "K-032, K-033; Adım 09",
  "modelPath": "backend/src/models/sales-order-lines.model.js",
  "ownerModules": [
    "sales"
  ],
  "migration": "20261109000100-orders.js"
});
// OrderLine modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.OrderLine) return sequelize.models.OrderLine;
 return sequelize.define('OrderLine',{...commonAttributes(),
  order_id:{...idField('order_id')},
  quote_line_id:{...idField('quote_line_id')},
  line_no:{type:DataTypes.INTEGER,allowNull:false},
  part_no:{type:DataTypes.TEXT,allowNull:false},
  description:{type:DataTypes.TEXT,allowNull:true},
  drawing_revision:{type:DataTypes.TEXT,allowNull:true},
  part_id:{...idField('part_id'),allowNull:true},
  part_revision_id:{...idField('part_revision_id'),allowNull:true},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  unit_price:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  original_due_date:{type:DataTypes.DATEONLY,allowNull:true},
  due_date:{type:DataTypes.DATEONLY,allowNull:true},
  lot_no:{type:DataTypes.TEXT,allowNull:true},
  material_grade:{type:DataTypes.TEXT,allowNull:true},
  material_size:{type:DataTypes.TEXT,allowNull:true},
  material_standard:{type:DataTypes.TEXT,allowNull:true},
  material_standard:{type:DataTypes.TEXT,allowNull:true},
  customer_inspection_required:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','completed','cancelled']]}},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},
  cancelled_by:{...idField('cancelled_by'),allowNull:true},
  cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'sales',tableName:'order_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
