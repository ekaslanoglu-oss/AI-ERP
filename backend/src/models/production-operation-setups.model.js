/** UYGULANDI: production.operation_setups Model.init eşdeğeri. Tabloyu yalnız migration 20261114000100-shop-floor oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Tasarım özeti (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "operation_setups",
  "model": "OperationSetups",
  "purpose": "Adımın tezgâh ayarı ve ilk parça onayı (K-047)",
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
      "name": "setup_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": true
    },
    {
      "name": "started_at",
      "type": "timestamptz",
      "nullable": false
    },
    {
      "name": "first_piece_status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "decided_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "decision_note",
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
      "field": "machine_id",
      "target": "system.machines",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "started_by_staff_id",
      "target": "system.staff",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "decided_by_staff_id",
      "target": "system.staff",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (operation_id, setup_no)",
    "first_piece_status not_required | pending | approved | rejected"
  ],
  "source": "K-044…K-050; Adım 11",
  "ownerModules": [
    "production"
  ],
  "migration": "20261114000100-shop-floor.js"
});
// OperationSetup modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.OperationSetup) return sequelize.models.OperationSetup;
 return sequelize.define('OperationSetup',{...commonAttributes(),
  operation_id:{...idField('operation_id')},
  setup_no:{type:DataTypes.INTEGER,allowNull:false},
  machine_id:{...idField('machine_id'),allowNull:true},
  reason:{type:DataTypes.TEXT,allowNull:true},
  started_at:{type:DataTypes.DATE,allowNull:false},
  started_by_staff_id:{...idField('started_by_staff_id')},
  first_piece_status:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['not_required','pending','approved','rejected']]}},
  decided_at:{type:DataTypes.DATE,allowNull:true},
  decided_by_staff_id:{...idField('decided_by_staff_id'),allowNull:true},
  decision_note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'operation_setups',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
