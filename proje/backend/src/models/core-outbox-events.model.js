/** TASARIM_ADAYI: İş verisiyle atomik yazılan olay.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "outbox_events",
  "model": "OutboxEvents",
  "purpose": "İş verisiyle atomik yazılan olay",
  "phase": "V1",
  "status": "TASARIM_ADAYI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
  ],
  "fields": [
    {
      "name": "event_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "schema_version",
      "type": "int",
      "nullable": false
    },
    {
      "name": "aggregate_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "aggregate_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "aggregate_version",
      "type": "int",
      "nullable": false
    },
    {
      "name": "payload",
      "type": "json",
      "nullable": false
    },
    {
      "name": "correlation_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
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
  "modelPath": "backend/src/models/core-outbox-events.model.js",
  "ownerModules": [
    "platform"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.outbox_events Model.init henüz uygulanmadı"); }
