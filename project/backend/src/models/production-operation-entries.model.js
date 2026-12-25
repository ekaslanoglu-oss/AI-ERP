/** UYGULANDI: production.operation_entries Model.init eşdeğeri. Tabloyu yalnız migration 20261114000100-shop-floor oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Tasarım özeti (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "operation_entries",
  "model": "OperationEntries",
  "purpose": "Adım adet kaydı: gerçekleştiren, sağlam/hatalı adet, kontrol eden (FRM-10 işlem sırası satırı)",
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
      "name": "entry_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "recorded_at",
      "type": "timestamptz",
      "nullable": false
    },
    {
      "name": "good_quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "nonconforming_quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "check_status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "checked_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "timestamptz",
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
      "field": "performed_by_staff_id",
      "target": "system.staff",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "checked_by_staff_id",
      "target": "system.staff",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "cancelled_by",
      "target": "system.users",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (operation_id, entry_no)",
    "check_status pending | approved | cancelled",
    "iptal gerekçeli; silinmez"
  ],
  "source": "K-044…K-050; Adım 11",
  "ownerModules": [
    "production"
  ],
  "migration": "20261114000100-shop-floor.js"
});
// OperationEntry modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.OperationEntry) return sequelize.models.OperationEntry;
 return sequelize.define('OperationEntry',{...commonAttributes(),
  operation_id:{...idField('operation_id')},
  setup_id:{...idField('setup_id'),allowNull:true},
  entry_no:{type:DataTypes.INTEGER,allowNull:false},
  performed_by_staff_id:{...idField('performed_by_staff_id')},
  recorded_at:{type:DataTypes.DATE,allowNull:false},
  good_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  nonconforming_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  // İş emrinden gelen adedi aşan kısım (fazla üretim, K-132).
  extra_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false,defaultValue:'0'},
  notes:{type:DataTypes.TEXT,allowNull:true},
  check_status:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['pending','approved','cancelled']]}},
  checked_at:{type:DataTypes.DATE,allowNull:true},
  checked_by_staff_id:{...idField('checked_by_staff_id'),allowNull:true},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},
  cancelled_by:{...idField('cancelled_by'),allowNull:true},
  cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'operation_entries',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
