/** UYGULANDI: roles Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes, idField, modelOptions } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "roles",
  "model": "Roles",
  "purpose": "Rol tanımları",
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
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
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
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/system-roles.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261029000100-create-system-identity.js"
});
export function defineModel(sequelize) {
  if (sequelize.models.Role) return sequelize.models.Role;
  const options = modelOptions('roles', sequelize);
  const model = sequelize.define('Role', { ...commonAttributes(),
    code: { type: DataTypes.TEXT, allowNull: false, unique: true, validate: { is: /^[a-z][a-z0-9_.-]*$/ } },
    name: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: true } },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  }, options);
  return model;
}
