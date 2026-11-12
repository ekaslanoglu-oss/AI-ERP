/** UYGULANDI: system.machines Model.init eşdeğeri. Tabloyu yalnız migration 20261112000100-work-order-routing oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "machines",
  "model": "Machines",
  "purpose": "Makine ve ekipman (CNC, CMM, lazer, kumpas…); FRM-10 makine/ekipman no",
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
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": true
    },
    {
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "machine_group_id",
      "target": "system.machine_groups",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE code",
    "Grup yalnız kind = machine"
  ],
  "source": "FRM-10; Adım 10",
  "modelPath": "backend/src/models/system-machines.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// Machine modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Machine) return sequelize.models.Machine;
 return sequelize.define('Machine',{...commonAttributes(),
  machine_group_id:{...idField('machine_group_id'),allowNull:true},
  code:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:true},
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['machine','measuring','other']]}},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'system',tableName:'machines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
