/** UYGULANDI: role_permissions Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes, idField, modelOptions } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "role_permissions",
  "model": "RolePermissions",
  "purpose": "Rol izin eşleştirmesi",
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
      "field": "role_id",
      "target": "system.roles",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "permission_id",
      "target": "system.permissions",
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
  "modelPath": "backend/src/models/system-role-permissions.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261029000100-create-system-identity.js"
});
export function defineModel(sequelize) {
  if (sequelize.models.RolePermission) return sequelize.models.RolePermission;
  const options = modelOptions('role_permissions', sequelize);
  options.indexes = [{ unique: true, name: 'role_permissions_pair_unique', fields: ['role_id','permission_id'] }];

  const model = sequelize.define('RolePermission', { ...commonAttributes(),
    role_id: idField('role_id'), permission_id: idField('permission_id'),
  }, options);
  return model;
}
