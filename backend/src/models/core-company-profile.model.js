/** UYGULANDI: core.company_profile Model.init eşdeğeri. Tabloyu yalnız migration 20261105000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "company_profile",
  "model": "CompanyProfile",
  "purpose": "Teklif çıktısındaki yüklenici firma bilgileri (tek satır)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id INTEGER = 1",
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
      "name": "legal_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "short_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "address",
      "type": "text",
      "nullable": false
    },
    {
      "name": "tax_office",
      "type": "text",
      "nullable": true
    },
    {
      "name": "tax_id",
      "type": "text",
      "nullable": true
    },
    {
      "name": "email",
      "type": "text",
      "nullable": true
    },
    {
      "name": "phone",
      "type": "text",
      "nullable": true
    },
    {
      "name": "form_code",
      "type": "text",
      "nullable": true
    },
    {
      "name": "form_published_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "form_revision",
      "type": "text",
      "nullable": true
    },
    {
      "name": "default_quote_notes",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [],
  "constraints": [
    "CHECK (id = 1): tek satır"
  ],
  "source": "Adım 08; FRM-04 teklif formu",
  "modelPath": "backend/src/models/core-company-profile.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261105000100-quotes.js"
});
// CompanyProfile modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.CompanyProfile) return sequelize.models.CompanyProfile;
 // Ortak alanlar; kimlik tek satır olduğu için INTEGER ve her zaman 1.
 const {id:_identity,...common}=commonAttributes();
 return sequelize.define('CompanyProfile',{...common,
  id:{type:DataTypes.INTEGER,primaryKey:true,allowNull:false},
  legal_name:{type:DataTypes.TEXT,allowNull:false},
  short_name:{type:DataTypes.TEXT,allowNull:false},
  address:{type:DataTypes.TEXT,allowNull:false},
  tax_office:{type:DataTypes.TEXT,allowNull:true},
  tax_id:{type:DataTypes.TEXT,allowNull:true},
  email:{type:DataTypes.TEXT,allowNull:true},
  phone:{type:DataTypes.TEXT,allowNull:true},
  form_code:{type:DataTypes.TEXT,allowNull:true},
  form_published_on:{type:DataTypes.DATEONLY,allowNull:true},
  form_revision:{type:DataTypes.TEXT,allowNull:true},
  default_quote_notes:{type:DataTypes.TEXT,allowNull:true},
  // İş emri formu (FRM-10) doküman bilgileri ve varsayılan sorumlular (migration 20261112000100-work-order-routing.js).
  wo_form_code:{type:DataTypes.TEXT,allowNull:true},
  wo_form_published_on:{type:DataTypes.DATEONLY,allowNull:true},
  wo_form_revision:{type:DataTypes.TEXT,allowNull:true},
  // Sipariş formu (müşteriye sipariş onayı) doküman bilgileri (migration 20261201000100-order-form-code.js).
  order_form_code:{type:DataTypes.TEXT,allowNull:true},
  order_form_published_on:{type:DataTypes.DATEONLY,allowNull:true},
  order_form_revision:{type:DataTypes.TEXT,allowNull:true},
  default_production_manager_id:{...idField('default_production_manager_id'),allowNull:true},
  default_quality_manager_id:{...idField('default_quality_manager_id'),allowNull:true},
  default_planning_engineer_id:{...idField('default_planning_engineer_id'),allowNull:true},
 },{sequelize,schema:'core',tableName:'company_profile',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
