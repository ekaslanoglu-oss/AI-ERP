/** UYGULANDI: production.operation_types Model.init eşdeğeri. Tabloyu migration 20261112000100-work-order-routing oluşturur; yapılış işaretleri 20261116000100 (K-058); ölçü işareti 20261119000200 (K-073). */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "operation_types",
  "model": "OperationTypes",
  "purpose": "İşlem türü (hammadde siparişi, frezeleme, tesviye, son kontrol…)",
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
      "name": "code",
      "type": "text",
      "nullable": true
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "category",
      "type": "text",
      "nullable": false
    },
    {
      "name": "requires_machine_group",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "in_house_allowed",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "subcontract_allowed",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "measurable",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "UNIQUE code (sistem türleri; şablonlar bu kodla bulur)",
    "UNIQUE lower(name)",
    "CHECK in_house_allowed OR subcontract_allowed"
  ],
  "source": "FRM-10 işlem sırası; Adım 10",
  "modelPath": "backend/src/models/production-operation-types.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// OperationType modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.OperationType) return sequelize.models.OperationType;
 return sequelize.define('OperationType',{...commonAttributes(),
  code:{type:DataTypes.TEXT,allowNull:true},
  name:{type:DataTypes.TEXT,allowNull:false},
  category:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['lifecycle','machining','manual','inspection']]}},
  requires_machine_group:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  in_house_allowed:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
  subcontract_allowed:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  measurable:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'production',tableName:'operation_types',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
