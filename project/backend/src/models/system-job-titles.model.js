/** UYGULANDI: system.job_titles Model.init eşdeğeri. Tabloyu yalnız migration 20261112000100-work-order-routing oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "job_titles",
  "model": "JobTitles",
  "purpose": "Görev (operatör, kalite mühendisi, üretim müdürü…) ve bölümü",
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
      "name": "department",
      "type": "text",
      "nullable": false
    },
    {
      "name": "starts_machining",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "works_machining",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "works_manual",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "works_lifecycle",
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
    "UNIQUE lower(name)"
  ],
  "source": "Adım 10 (Personel)",
  "modelPath": "backend/src/models/system-job-titles.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261112000100-work-order-routing.js"
});
// JobTitle modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.JobTitle) return sequelize.models.JobTitle;
 return sequelize.define('JobTitle',{...commonAttributes(),
  name:{type:DataTypes.TEXT,allowNull:false},
  department:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['production','quality','planning','sales','warehouse','purchasing','management','other']]}},
  // Atölye adım yetkileri (K-062, migration 20261116000300).
  starts_machining:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  works_machining:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  works_manual:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  works_lifecycle:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'system',tableName:'job_titles',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
