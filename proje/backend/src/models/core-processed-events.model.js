/** TASARIM_ADAYI: Abonenin atomik işlenme kanıtı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "processed_events",
  "model": "ProcessedEvents",
  "purpose": "Abonenin atomik işlenme kanıtı",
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
      "name": "subscriber",
      "type": "text",
      "nullable": false
    },
    {
      "name": "processed_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "event_id",
      "target": "core.outbox_events",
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
  "modelPath": "backend/src/models/core-processed-events.model.js",
  "ownerModules": [
    "platform"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.processed_events Model.init henüz uygulanmadı"); }
