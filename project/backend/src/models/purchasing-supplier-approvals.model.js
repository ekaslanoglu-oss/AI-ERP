/** UYGULANDI: purchasing.supplier_approvals Model.init eşdeğeri. Tabloyu yalnız migration 20261218000200-supplier-approvals oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Tedarikçi proses onay kaydı (K-113).
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_approvals",
  "model": "SupplierApproval",
  "purpose": "Tedarikçi proses onayı: tedarikçi + dış proses türü için belge no, veren kurum, geçerlilik; talep → onay / ret → geri alma (K-113). Gönderimi engellemez, uyarı verir",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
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
    { "name": "supplier_id", "type": "bigint", "nullable": false },
    { "name": "process_type_id", "type": "bigint", "nullable": false },
    { "name": "status", "type": "text", "nullable": false },
    { "name": "document_no", "type": "text", "nullable": false },
    { "name": "issuer", "type": "text", "nullable": true },
    { "name": "valid_from", "type": "date", "nullable": false },
    { "name": "valid_until", "type": "date", "nullable": false },
    { "name": "notes", "type": "text", "nullable": true },
    { "name": "decided_at", "type": "timestamptz", "nullable": true },
    { "name": "decided_by", "type": "bigint", "nullable": true },
    { "name": "decision_note", "type": "text", "nullable": true },
    { "name": "revoked_at", "type": "timestamptz", "nullable": true },
    { "name": "revoked_by", "type": "bigint", "nullable": true },
    { "name": "revoke_reason", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "supplier_id", "target": "purchasing.suppliers", "onDelete": "RESTRICT" },
    { "field": "process_type_id", "target": "external.process_types", "onDelete": "RESTRICT" },
    { "field": "decided_by", "target": "system.users", "onDelete": "RESTRICT" },
    { "field": "revoked_by", "target": "system.users", "onDelete": "RESTRICT" }
  ],
  "migration": "20261218000200-supplier-approvals.js",
  "modelPath": "backend/src/models/purchasing-supplier-approvals.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.SupplierApproval) return sequelize.models.SupplierApproval;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), day=allowNull=>({type:DataTypes.DATEONLY,allowNull}), at=allowNull=>({type:DataTypes.DATE,allowNull});
 return sequelize.define('SupplierApproval',{...commonAttributes(),
  supplier_id:i(false),process_type_id:i(false),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending',validate:{isIn:[['pending','approved','rejected','revoked']]}},
  document_no:t(false),issuer:t(true),valid_from:day(false),valid_until:day(false),notes:t(true),
  decided_at:at(true),decided_by:i(true),decision_note:t(true),revoked_at:at(true),revoked_by:i(true),revoke_reason:t(true),
 },{sequelize,schema:'purchasing',tableName:'supplier_approvals',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
