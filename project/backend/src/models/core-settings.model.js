/** UYGULANDI: core.settings (K-139). Tabloyu yalnız migration 20261226000200 oluşturur.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "settings",
  "model": "Settings",
  "purpose": "Doğrulanmış uygulama ayarı",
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
      "name": "key",
      "type": "text",
      "nullable": false
    },
    {
      "name": "value",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "UNIQUE (key)",
    "CHECK value: en çok 6 haneli tamsayı; ayarın kendi sınırı core/app-settings.js'te"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/core-settings.model.js",
  "ownerModules": [
    "settings"
  ],
  "migration": "20261226000200-app-settings.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Settings) return sequelize.models.Settings;
 return sequelize.define('Settings',{...commonAttributes(),
  key:{type:DataTypes.TEXT,allowNull:false,unique:true},
  value:{type:DataTypes.JSONB,allowNull:false},
 },{sequelize,schema:'core',tableName:'settings',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
