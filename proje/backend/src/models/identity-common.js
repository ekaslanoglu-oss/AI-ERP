import { DataTypes } from 'sequelize';
// DB BIGINT değerleri JSON'a string olarak taşınır; Number'a dönüştürülmez.
export const idField = name => ({ type: DataTypes.BIGINT, allowNull: false,
  get() { const value = this.getDataValue(name); return value == null ? value : String(value); } });
export function commonAttributes() {
  return { id: { ...idField('id'), primaryKey: true, autoIncrement: true },
    created_by: { ...idField('created_by'), allowNull: true },
    updated_by: { ...idField('updated_by'), allowNull: true },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  };
}
export const modelOptions = (tableName, sequelize) => ({ sequelize, schema: 'system', tableName,
  freezeTableName: true, timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at', version: 'version' });
