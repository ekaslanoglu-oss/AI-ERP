/** TASARIM_ADAYI: Kullanıcıya kalıcı bildirim.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "notifications",
  "model": "Notifications",
  "purpose": "Kullanıcıya kalıcı bildirim",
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
      "name": "type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "title",
      "type": "text",
      "nullable": false
    },
    {
      "name": "body",
      "type": "text",
      "nullable": false
    },
    {
      "name": "link",
      "type": "text",
      "nullable": true
    },
    {
      "name": "read_at",
      "type": "time",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "recipient_id",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "event_id",
      "target": "core.outbox_events",
      "nullable": true,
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
  "modelPath": "backend/src/models/core-notifications.model.js",
  "ownerModules": [
    "notifications"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.notifications Model.init henüz uygulanmadı"); }
