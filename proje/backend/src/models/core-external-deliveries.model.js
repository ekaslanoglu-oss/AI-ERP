/** TASARIM_ADAYI: Kuyruk kaybında yeniden kurulabilen dış iş.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "external_deliveries",
  "model": "ExternalDeliveries",
  "purpose": "Kuyruk kaybında yeniden kurulabilen dış iş",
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
      "name": "provider",
      "type": "text",
      "nullable": false
    },
    {
      "name": "idempotency_key",
      "type": "text",
      "nullable": false
    },
    {
      "name": "payload_snapshot",
      "type": "json",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "provider_reference",
      "type": "text",
      "nullable": true
    },
    {
      "name": "last_error_code",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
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
  "modelPath": "backend/src/models/core-external-deliveries.model.js",
  "ownerModules": [
    "platform"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.external_deliveries Model.init henüz uygulanmadı"); }
