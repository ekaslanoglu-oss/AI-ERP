/** UYGULANDI: external.process_emails Model.init eşdeğeri. Tabloyu yalnız migration 20261218000300-supplier-emails oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Tedarikçiye giden e-posta kaydı (K-114).
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "process_emails",
  "model": "ProcessEmail",
  "purpose": "Tedarikçiye giden e-posta: satın alma siparişi / teklif talebi / dış proses gönderimi, alıcı, konu, metin, Brevo sonucu ve elle sonuçlandırma (K-114). Gelen e-posta Q11",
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
    { "name": "document_type", "type": "text", "nullable": false },
    { "name": "document_id", "type": "bigint", "nullable": false },
    { "name": "document_number", "type": "text", "nullable": false },
    { "name": "supplier_id", "type": "bigint", "nullable": false },
    { "name": "recipient", "type": "text", "nullable": false },
    { "name": "subject", "type": "text", "nullable": false },
    { "name": "text_content", "type": "text", "nullable": false },
    { "name": "requested_by", "type": "bigint", "nullable": false },
    { "name": "idempotency_key", "type": "text", "nullable": false },
    { "name": "request_hash", "type": "text", "nullable": false },
    { "name": "provider_key", "type": "uuid", "nullable": false },
    { "name": "status", "type": "text", "nullable": false },
    { "name": "provider_message_id", "type": "text", "nullable": true },
    { "name": "error_code", "type": "text", "nullable": true },
    { "name": "finished_at", "type": "timestamptz", "nullable": true },
    { "name": "resolved_at", "type": "timestamptz", "nullable": true },
    { "name": "resolved_by", "type": "bigint", "nullable": true },
    { "name": "resolution_reason", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "supplier_id", "target": "purchasing.suppliers", "onDelete": "RESTRICT" },
    { "field": "requested_by", "target": "system.users", "onDelete": "RESTRICT" },
    { "field": "resolved_by", "target": "system.users", "onDelete": "RESTRICT" }
  ],
  "migration": "20261218000300-supplier-emails.js",
  "modelPath": "backend/src/models/external-process-emails.model.js",
  "ownerModules": [
    "external"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.ProcessEmail) return sequelize.models.ProcessEmail;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), at=allowNull=>({type:DataTypes.DATE,allowNull});
 return sequelize.define('ProcessEmail',{...commonAttributes(),
  document_type:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['purchase_order','supplier_quote','dispatch']]}},
  document_id:i(false),document_number:t(false),supplier_id:i(false),recipient:t(false),subject:t(false),text_content:t(false),
  requested_by:i(false),idempotency_key:t(false),request_hash:t(false),provider_key:{type:DataTypes.UUID,allowNull:false},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'pending',validate:{isIn:[['pending','accepted','failed','unknown','confirmed_accepted','confirmed_not_sent']]}},
  provider_message_id:t(true),error_code:t(true),finished_at:at(true),resolved_at:at(true),resolved_by:i(true),resolution_reason:t(true),
 },{sequelize,schema:'external',tableName:'process_emails',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
