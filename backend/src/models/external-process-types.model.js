/** UYGULANDI: external.process_types Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "process_types",
  "model": "ProcessTypes",
  "purpose": "Dış proses türü (ısıl işlem, kaplama…); başlangıç listesi migration ile gelir",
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
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "default_stage",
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
    "UNIQUE (lower(name), default_stage) — aynı ad farklı aşamada ayrı kayıt olabilir (K-059, migration 20261116000200)",
    "default_stage: pre | post"
  ],
  "source": "İş akışı belgesi v1.2 Bölüm 3; Adım 09",
  "modelPath": "backend/src/models/external-process-types.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261109000100-orders.js"
});
// ProcessType modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.ProcessType) return sequelize.models.ProcessType;
 return sequelize.define('ProcessType',{...commonAttributes(),
  name:{type:DataTypes.TEXT,allowNull:false},
  default_stage:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['pre','post']]}},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'external',tableName:'process_types',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
