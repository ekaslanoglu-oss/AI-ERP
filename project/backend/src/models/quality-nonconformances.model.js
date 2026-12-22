/** UYGULANDI: quality.nonconformances Model.init eşdeğeri. Tabloyu yalnız migration 20261114000100-shop-floor oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Tasarım özeti (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "nonconformances",
  "model": "Nonconformances",
  "purpose": "Uygunsuzluk (UYG) raporu: etkilenen adet, kalite kararı, kurtarılan adet (K-049, B04)",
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
      "name": "source",
      "type": "text",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": false
    },
    {
      "name": "detected_at",
      "type": "timestamptz",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "disposition",
      "type": "text",
      "nullable": true
    },
    {
      "name": "disposition_note",
      "type": "text",
      "nullable": true
    },
    {
      "name": "customer_deviation_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "disposition_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "recovered_quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "closed_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "close_note",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "setup_id",
      "target": "production.operation_setups",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "entry_id",
      "target": "production.operation_entries",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "detected_by_staff_id",
      "target": "system.staff",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "disposition_by_staff_id",
      "target": "system.staff",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "closed_by_staff_id",
      "target": "system.staff",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (number) UYG-YYYY-NNNN",
    "status open | rework | closed",
    "olduğu gibi kullan → müşteri sapma no zorunlu"
  ],
  "source": "K-044…K-050; Adım 11",
  "ownerModules": [
    "quality"
  ],
  "migration": "20261114000100-shop-floor.js"
});
// Nonconformance modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Nonconformance) return sequelize.models.Nonconformance;
 return sequelize.define('Nonconformance',{...commonAttributes(),
  number:{type:DataTypes.TEXT,allowNull:false},
  work_order_id:{...idField('work_order_id')},
  operation_id:{...idField('operation_id')},
  setup_id:{...idField('setup_id'),allowNull:true},
  entry_id:{...idField('entry_id'),allowNull:true},
  source:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['first_piece','production','inspection','incoming','customer_return','quality_hold','customer_inspection']]}},
  quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  description:{type:DataTypes.TEXT,allowNull:false},
  detected_by_staff_id:{...idField('detected_by_staff_id')},
  detected_at:{type:DataTypes.DATE,allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','rework','closed']]}},
  disposition:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['scrap','rework','use_as_is','return']]}},
  disposition_note:{type:DataTypes.TEXT,allowNull:true},
  customer_deviation_no:{type:DataTypes.TEXT,allowNull:true},
  // Hurda / uygunsuzluk nedeni (K-117; migration 20261218000600).
  reason_id:{...idField('reason_id'),allowNull:true},
  disposition_by_staff_id:{...idField('disposition_by_staff_id'),allowNull:true},
  disposition_at:{type:DataTypes.DATE,allowNull:true},
  recovered_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false,defaultValue:'0'},
  closed_at:{type:DataTypes.DATE,allowNull:true},
  closed_by_staff_id:{...idField('closed_by_staff_id'),allowNull:true},
  close_note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'nonconformances',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
