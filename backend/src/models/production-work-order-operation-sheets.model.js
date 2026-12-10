/** UYGULANDI: production.work_order_operation_sheets Model.init eşdeğeri. Tabloyu yalnız migration 20261112000100-work-order-routing oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_order_operation_sheets",
  "model": "WorkOrderOperationSheets",
  "purpose": "Talaşlı imalat operasyon föyü (FRM-10)",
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
      "name": "sequence_label",
      "type": "text",
      "nullable": true
    },
    {
      "name": "fixture_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "vise_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "cam_program_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "cam_program_revision",
      "type": "text",
      "nullable": true
    },
    {
      "name": "cycle_minutes",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "setup_minutes",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "raw_material_size",
      "type": "text",
      "nullable": true
    },
    {
      "name": "measurement_ratio",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "sub_operations",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE operation_id",
    "tools:{type:DataTypes.JSONB,allowNull:false,defaultValue:[]},sub_operations: metin dizisi, en çok 20"
  ],
  "source": "FRM-10; Adım 10",
  "modelPath": "backend/src/models/production-work-order-operation-sheets.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// WorkOrderOperationSheet modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.WorkOrderOperationSheet) return sequelize.models.WorkOrderOperationSheet;
 return sequelize.define('WorkOrderOperationSheet',{...commonAttributes(),
  operation_id:{...idField('operation_id')},
  sequence_label:{type:DataTypes.TEXT,allowNull:true},
  fixture_no:{type:DataTypes.TEXT,allowNull:true},
  vise_no:{type:DataTypes.TEXT,allowNull:true},
  cam_program_no:{type:DataTypes.TEXT,allowNull:true},
  cam_program_revision:{type:DataTypes.TEXT,allowNull:true},
  cycle_minutes:{type:DataTypes.DECIMAL(10,2),allowNull:true},
  setup_minutes:{type:DataTypes.DECIMAL(10,2),allowNull:true},
  raw_material_size:{type:DataTypes.TEXT,allowNull:true},
  measurement_ratio:{type:DataTypes.DECIMAL(5,2),allowNull:true},
  notes:{type:DataTypes.TEXT,allowNull:true},
  sub_operations:{type:DataTypes.JSONB,allowNull:false,defaultValue:[]},
 },{sequelize,schema:'production',tableName:'work_order_operation_sheets',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
