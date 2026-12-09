/** UYGULANDI: purchasing.supplier_certificates Model.init eşdeğeri. Tabloyu yalnız migration 20261208000100-supplier-evaluations oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Tedarikçi onay kanıtı belgesi (K-100).
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_certificates",
  "model": "SupplierCertificate",
  "purpose": "Tedarikçi onay kanıtı: AS9100 / ISO 9001 / NADCAP / ISO 14001 / diğer; belge no, veren kuruluş, geçerlilik (K-100). Dosya eki Q08 sonrası",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "supplier_id", "type": "bigint", "nullable": false},
    {"name": "kind", "type": "text", "nullable": false},
    {"name": "name", "type": "text", "nullable": true},
    {"name": "document_no", "type": "text", "nullable": false},
    {"name": "issuer", "type": "text", "nullable": true},
    {"name": "valid_until", "type": "date", "nullable": true},
    {"name": "notes", "type": "text", "nullable": true},
    {"name": "active", "type": "boolean", "nullable": false},
    {"name": "removed_at", "type": "time", "nullable": true},
    {"name": "removed_by", "type": "bigint", "nullable": true}
  ],
  "relations": [
    {"field": "supplier_id", "target": "purchasing.suppliers", "onDelete": "RESTRICT"},
    {"field": "removed_by", "target": "system.users", "onDelete": "RESTRICT"}
  ],
  "constraints": ["Etkin belgede (supplier_id, kind, lower(document_no)) tekil", "kind='other' ise name zorunlu"],
  "migration": "20261208000100-supplier-evaluations.js",
  "modelPath": "backend/src/models/purchasing-supplier-certificates.model.js",
  "ownerModules": ["purchasing"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.SupplierCertificate) return sequelize.models.SupplierCertificate;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull});
 return sequelize.define('SupplierCertificate',{...commonAttributes(),
  supplier_id:{type:DataTypes.BIGINT,allowNull:false},kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['as9100','iso9001','nadcap','iso14001','other']]}},
  name:t(true),document_no:t(false),issuer:t(true),valid_until:{type:DataTypes.DATEONLY,allowNull:true},notes:t(true),
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},removed_at:{type:DataTypes.DATE,allowNull:true},removed_by:{type:DataTypes.BIGINT,allowNull:true},
 },{sequelize,schema:'purchasing',tableName:'supplier_certificates',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
