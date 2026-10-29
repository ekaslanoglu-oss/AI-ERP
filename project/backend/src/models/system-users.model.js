/** UYGULANDI: users Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes, idField, modelOptions } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "users",
  "model": "Users",
  "purpose": "Kullanıcı ve operatör kimliği",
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
      "name": "email",
      "type": "text",
      "nullable": false
    },
    {
      "name": "password_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "full_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "employee_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "locked_until",
      "type": "time",
      "nullable": true
    },
    {
      "name": "pin_hash",
      "type": "text",
      "nullable": true
    },
    {
      "name": "permission_version",
      "type": "int",
      "nullable": false
    },
    {
      "name": "notice_version",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notice_read_at",
      "type": "time",
      "nullable": true
    }
  ],
  "relations": [],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/system-users.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261029000100-create-system-identity.js"
});
export function defineModel(sequelize) {
  if (sequelize.models.User) return sequelize.models.User;
  const options = modelOptions('users', sequelize);
  options.defaultScope = { attributes: { exclude: ['password_hash', 'pin_hash'] } };
  options.scopes = { withCredentials: { attributes: {} } };

  const model = sequelize.define('User', { ...commonAttributes(),
    email: { type: DataTypes.TEXT, allowNull: false, unique: true,
      set(value) { this.setDataValue('email', typeof value === 'string' ? value.trim().toLowerCase() : value); },
      validate: { isEmail: true, len: [3,254] } },
    password_hash: { type: DataTypes.TEXT, allowNull: false, validate: { len: [20,2048] } },
    full_name: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: true, notBlank(value) { if (!value?.trim()) throw new Error('Ad soyad boş olamaz.'); } } },
    employee_no: { type: DataTypes.TEXT, allowNull: true, unique: true },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    locked_until: { type: DataTypes.DATE, allowNull: true }, pin_hash: { type: DataTypes.TEXT, allowNull: true },
    permission_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1 } },
    notice_version: { type: DataTypes.TEXT, allowNull: true }, notice_read_at: { type: DataTypes.DATE, allowNull: true },
  }, options);
  model.prototype.toJSON = function () {
    const data = { ...this.get({ plain: true }) };
    delete data.password_hash; delete data.pin_hash;
    return data;
  };
  return model;
}
