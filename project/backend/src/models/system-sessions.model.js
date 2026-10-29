import { DataTypes } from 'sequelize';
import { commonAttributes,idField,modelOptions } from './identity-common.js';
export const modelPlan=Object.freeze({
  "schema": "system",
  "table": "sessions",
  "model": "Sessions",
  "purpose": "Ofis ve tablet oturumu",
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
      "name": "device_id",
      "type": "text",
      "nullable": true
    },
    {
      "name": "revoked_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "expires_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "token_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "permission_version",
      "type": "int",
      "nullable": false
    },
    {
      "name": "last_seen_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "user_id",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/system-sessions.model.js",
  "ownerModules": [
    "auth"
  ],
  "migration": "20261029000200-create-auth-sessions.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Session) return sequelize.models.Session;
 return sequelize.define('Session',{
 ...commonAttributes(),user_id:idField('user_id'),
 token_hash:{type:DataTypes.TEXT,allowNull:false,unique:true},
 permission_version:{type:DataTypes.INTEGER,allowNull:false},
 device_id:{type:DataTypes.TEXT},revoked_at:{type:DataTypes.DATE},
 expires_at:{type:DataTypes.DATE,allowNull:false},
 last_seen_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW}
 },{...modelOptions('sessions',sequelize),defaultScope:{attributes:{exclude:['token_hash']}}});
}
