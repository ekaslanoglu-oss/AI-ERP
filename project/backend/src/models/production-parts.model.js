/** UYGULANDI: production.parts Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "parts",
  "model": "Parts",
  "purpose": "Parça kartı; ilk sipariş onayında otomatik açılır (K-032)",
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
      "name": "part_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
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
      "name": "active",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "is_critical",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "customer_id",
      "target": "sales.customers",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (customer_id, part_no)",
    "Silme yok; pasife alma"
  ],
  "source": "K-032; Adım 09",
  "modelPath": "backend/src/models/production-parts.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261109000100-orders.js"
});
// Part modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Part) return sequelize.models.Part;
 return sequelize.define('Part',{...commonAttributes(),
  customer_id:{...idField('customer_id')},
  part_no:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:true},
  material_grade:{type:DataTypes.TEXT,allowNull:true},
  material_size:{type:DataTypes.TEXT,allowNull:true},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
  // Kritik parça işareti (K-145; migration 20261226000700).
  is_critical:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
 },{sequelize,schema:'production',tableName:'parts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
