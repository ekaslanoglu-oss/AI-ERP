/** UYGULANDI: quality.measurements Model.init eşdeğeri. Tabloyu yalnız migration 20261114000100-shop-floor oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Tasarım özeti (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "measurements",
  "model": "Measurements",
  "purpose": "Ölçüm değeri (ilk parça veya örnek); tolerans dışı değer de saklanır (B06)",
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
      "name": "context",
      "type": "text",
      "nullable": false
    },
    {
      "name": "piece_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "value",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "attribute_ok",
      "type": "boolean",
      "nullable": true
    },
    {
      "name": "result",
      "type": "text",
      "nullable": false
    },
    {
      "name": "instrument",
      "type": "text",
      "nullable": true
    },
    {
      "name": "measured_at",
      "type": "timestamptz",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "characteristic_id",
      "target": "production.work_order_characteristics",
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
      "field": "measured_by_staff_id",
      "target": "system.staff",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "first_piece → setup_id; sample → entry_id",
    "değer veya uygun/uygun değil (biri)",
    "değişmez"
  ],
  "source": "K-044…K-050; Adım 11",
  "ownerModules": [
    "quality"
  ],
  "migration": "20261114000100-shop-floor.js"
});
// Measurement modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Measurement) return sequelize.models.Measurement;
 return sequelize.define('Measurement',{...commonAttributes(),
  characteristic_id:{...idField('characteristic_id')},
  operation_id:{...idField('operation_id')},
  context:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['first_piece','sample']]}},
  setup_id:{...idField('setup_id'),allowNull:true},
  entry_id:{...idField('entry_id'),allowNull:true},
  piece_no:{type:DataTypes.INTEGER,allowNull:false},
  value:{type:DataTypes.DECIMAL(14,4),allowNull:true},
  attribute_ok:{type:DataTypes.BOOLEAN,allowNull:true},
  result:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['pass','fail']]}},
  instrument:{type:DataTypes.TEXT,allowNull:true},
  measured_by_staff_id:{...idField('measured_by_staff_id')},
  measured_at:{type:DataTypes.DATE,allowNull:false},
 },{sequelize,schema:'quality',tableName:'measurements',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
