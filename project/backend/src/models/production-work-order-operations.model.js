/** UYGULANDI: production.work_order_operations Model.init eşdeğeri. Tabloyu yalnız migration 20261112000100-work-order-routing oluşturur; execution'a 'purchase' 20261118000200, process_standard 20261118000300 ekler. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_order_operations",
  "model": "WorkOrderOperations",
  "purpose": "İş emri işlem sırası (FRM-10 İşlem sırası)",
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
      "name": "step_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "execution",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": true
    },
    {
      "name": "document_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "planned_quantity",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "process_standard",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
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
      "field": "operation_type_id",
      "target": "production.operation_types",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "process_type_id",
      "target": "external.process_types",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "machine_group_id",
      "target": "system.machine_groups",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "machine_id",
      "target": "system.machines",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (work_order_id, step_no) DEFERRABLE",
    "external_process ↔ process_type_id",
    "status planned | started | completed (Adım 11, 20261114000100-shop-floor.js)"
  ],
  "source": "K-040…K-043; FRM-10; Adım 10",
  "modelPath": "backend/src/models/production-work-order-operations.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// WorkOrderOperation modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.WorkOrderOperation) return sequelize.models.WorkOrderOperation;
 return sequelize.define('WorkOrderOperation',{...commonAttributes(),
  work_order_id:{...idField('work_order_id')},
  operation_type_id:{...idField('operation_type_id'),allowNull:true},
  process_type_id:{...idField('process_type_id'),allowNull:true},
  machine_group_id:{...idField('machine_group_id'),allowNull:true},
  machine_id:{...idField('machine_id'),allowNull:true},
  step_no:{type:DataTypes.INTEGER,allowNull:false},
  execution:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['purchase','in_house','subcontract','external_process']]}},
  // K-070 (migration 20261118000300): dış proseste uygulanacak standart.
  process_standard:{type:DataTypes.TEXT,allowNull:true},
  description:{type:DataTypes.TEXT,allowNull:true},
  document_no:{type:DataTypes.TEXT,allowNull:true},
  planned_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:true},
  notes:{type:DataTypes.TEXT,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'planned',validate:{isIn:[['planned','started','completed']]}},
  // Adım 11 (migration 20261114000100-shop-floor.js): başlatan/bitiren personel ve zamanlar; ilk parça gereği başlarken dondurulur.
  first_piece_required:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  // Planlamacı CNC adımında ilk parça onayını kapatabilir (K-053).
  first_piece_waived:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  // İlk ürünlerin kafileye geri katıldığı seri adım (K-054); işaret yoksa talaşlı olmayan ilk seri adım.
  first_articles_join:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  started_at:{type:DataTypes.DATE,allowNull:true},
  started_by_staff_id:{...idField('started_by_staff_id'),allowNull:true},
  completed_at:{type:DataTypes.DATE,allowNull:true},
  completed_by_staff_id:{...idField('completed_by_staff_id'),allowNull:true},
  short_close_reason:{type:DataTypes.TEXT,allowNull:true},
  // Atlanan adım (K-136): bitmiş sayılır, adet akışına girmez.
  skipped:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
 },{sequelize,schema:'production',tableName:'work_order_operations',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
