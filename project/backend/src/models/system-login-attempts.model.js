import { DataTypes } from 'sequelize';
import { commonAttributes,idField,modelOptions } from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "system",
  "table": "login_attempts",
  "model": "LoginAttempts",
  "purpose": "Giriş denemesi ve sınırlama",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
  ],
  "fields": [
    {
      "name": "subject_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "outcome",
      "type": "text",
      "nullable": false
    },
    {
      "name": "ip_hash",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/system-login-attempts.model.js",
  "ownerModules": [
    "auth"
  ],
  "migration": "20261029000200-create-auth-sessions.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.LoginAttempt) return sequelize.models.LoginAttempt;
 return sequelize.define('LoginAttempt',{
 id:{...idField('id'),primaryKey:true,autoIncrement:true},
 created_by:{...idField('created_by'),allowNull:true},
 subject_hash:{type:DataTypes.TEXT,allowNull:false},
 occurred_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
 outcome:{type:DataTypes.TEXT,allowNull:false},
 ip_hash:{type:DataTypes.TEXT,allowNull:false}
 },{sequelize,schema:'system',tableName:'login_attempts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
