/** UYGULANDI: user_roles Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes, idField, modelOptions } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "user_roles",
  "model": "UserRoles",
  "purpose": "Kullanıcı rol ataması",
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
  "fields": [],
  "relations": [
    {
      "field": "user_id",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "role_id",
      "target": "system.roles",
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
  "modelPath": "backend/src/models/system-user-roles.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261029000100-create-system-identity.js"
});
export function defineModel(sequelize) {
  if (sequelize.models.UserRole) return sequelize.models.UserRole;
  const options = modelOptions('user_roles', sequelize);
  options.indexes = [{ unique: true, name: 'user_roles_pair_unique', fields: ['user_id','role_id'] }];

  const model = sequelize.define('UserRole', { ...commonAttributes(),
    user_id: idField('user_id'), role_id: idField('role_id'),
  }, options);
  return model;
}
