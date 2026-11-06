/** UYGULANDI: core.company_bank_accounts Model.init eşdeğeri. Tabloyu yalnız migration 20261105000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "company_bank_accounts",
  "model": "CompanyBankAccounts",
  "purpose": "Para birimi başına firma banka hesabı",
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
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "bank_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "branch",
      "type": "text",
      "nullable": true
    },
    {
      "name": "iban",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "UNIQUE (currency); TRY | USD | EUR",
    "IBAN biçimi + mod-97 (serviste)"
  ],
  "source": "Adım 08",
  "modelPath": "backend/src/models/core-company-bank-accounts.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261105000100-quotes.js"
});
// CompanyBankAccount modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.CompanyBankAccount) return sequelize.models.CompanyBankAccount;
 return sequelize.define('CompanyBankAccount',{...commonAttributes(),
  currency:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['TRY','USD','EUR']]}},
  bank_name:{type:DataTypes.TEXT,allowNull:false},
  branch:{type:DataTypes.TEXT,allowNull:true},
  iban:{type:DataTypes.TEXT,allowNull:false},
 },{sequelize,schema:'core',tableName:'company_bank_accounts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
