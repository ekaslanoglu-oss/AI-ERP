/** TASARIM_ADAYI: Bildirim kanalı tercihi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "notification_preferences",
  "model": "NotificationPreferences",
  "purpose": "Bildirim kanalı tercihi",
  "phase": "V1",
  "status": "TASARIM_ADAYI",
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
      "name": "event_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "channel",
      "type": "text",
      "nullable": false
    },
    {
      "name": "enabled",
      "type": "bool",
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
  "modelPath": "backend/src/models/core-notification-preferences.model.js",
  "ownerModules": [
    "notifications"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.notification_preferences Model.init henüz uygulanmadı"); }
