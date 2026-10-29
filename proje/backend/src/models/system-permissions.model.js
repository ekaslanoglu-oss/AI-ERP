/** UYGULANDI: permissions Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes, idField, modelOptions } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "permissions",
  "model": "Permissions",
  "purpose": "Eylem ve alan izinleri",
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
      "name": "description",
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
  "modelPath": "backend/src/models/system-permissions.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261029000100-create-system-identity.js"
});
export function defineModel(sequelize) {
  if (sequelize.models.Permission) return sequelize.models.Permission;
  const options = modelOptions('permissions', sequelize);
  const model = sequelize.define('Permission', { ...commonAttributes(),
    code: { type: DataTypes.TEXT, allowNull: false, unique: true, validate: { is: /^[a-z][a-z0-9_.-]*$/ } },
    description: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: true } },
  }, options);
  return model;
}
