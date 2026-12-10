/** UYGULANDI: system.machine_groups Model.init eşdeğeri. Tabloyu yalnız migration 20261112000100-work-order-routing oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "machine_groups",
  "model": "MachineGroups",
  "purpose": "Tezgâh grubu (3 eksen, 4 eksen, 5 eksen, torna); işlem sırasında seçilir (K-041)",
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
    "UNIQUE code"
  ],
  "source": "K-041; Adım 10",
  "modelPath": "backend/src/models/system-machine-groups.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// MachineGroup modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.MachineGroup) return sequelize.models.MachineGroup;
 return sequelize.define('MachineGroup',{...commonAttributes(),
  code:{type:DataTypes.TEXT,allowNull:false},
  name:{type:DataTypes.TEXT,allowNull:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'system',tableName:'machine_groups',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
