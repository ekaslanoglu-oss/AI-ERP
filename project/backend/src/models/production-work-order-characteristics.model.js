/** UYGULANDI: production.work_order_characteristics Model.init eşdeğeri. Tabloyu yalnız migration 20261114000100-shop-floor oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Tasarım özeti (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_order_characteristics",
  "model": "WorkOrderCharacteristics",
  "purpose": "İş emri adımının ölçülecek karakteristikleri (balon no, nominal, limitler; kumpas ölçüm formu)",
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
      "name": "sort_order",
      "type": "int",
      "nullable": false
    },
    {
      "name": "balloon_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": true
    },
    {
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "nominal",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "lower_limit",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "upper_limit",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "unit",
      "type": "text",
      "nullable": true
    },
    {
      "name": "instrument",
      "type": "text",
      "nullable": true
    },
    {
      "name": "is_key",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "key_interval",
      "type": "int",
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
    }
  ],
  "constraints": [
    "UNIQUE (operation_id, sort_order)",
    "variable: nominal + alt ≤ üst limit; attribute: değer yok"
  ],
  "source": "K-044…K-050; Adım 11",
  "ownerModules": [
    "production"
  ],
  "migration": "20261114000100-shop-floor.js"
});
// WorkOrderCharacteristic modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.WorkOrderCharacteristic) return sequelize.models.WorkOrderCharacteristic;
 return sequelize.define('WorkOrderCharacteristic',{...commonAttributes(),
  operation_id:{...idField('operation_id')},
  sort_order:{type:DataTypes.INTEGER,allowNull:false},
  balloon_no:{type:DataTypes.TEXT,allowNull:false},
  description:{type:DataTypes.TEXT,allowNull:true},
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['variable','attribute']]}},
  nominal:{type:DataTypes.DECIMAL(14,4),allowNull:true},
  lower_limit:{type:DataTypes.DECIMAL(14,4),allowNull:true},
  upper_limit:{type:DataTypes.DECIMAL(14,4),allowNull:true},
  unit:{type:DataTypes.TEXT,allowNull:true},
  instrument:{type:DataTypes.TEXT,allowNull:true},
  // Kritik ölçü ve sıklığı (K-145; migration 20261226000700).
  is_key:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  key_interval:{type:DataTypes.INTEGER,allowNull:true},
 },{sequelize,schema:'production',tableName:'work_order_characteristics',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
