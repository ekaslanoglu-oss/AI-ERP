/** TASARIM_ADAYI: HTTP ve offline komut tekrar koruması.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "idempotency_records",
  "model": "IdempotencyRecords",
  "purpose": "HTTP ve offline komut tekrar koruması",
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
      "name": "scope",
      "type": "text",
      "nullable": false
    },
    {
      "name": "key",
      "type": "text",
      "nullable": false
    },
    {
      "name": "request_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "response_status",
      "type": "int",
      "nullable": true
    },
    {
      "name": "response_body",
      "type": "json",
      "nullable": true
    },
    {
      "name": "expires_at",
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
  "modelPath": "backend/src/models/core-idempotency-records.model.js",
  "ownerModules": [
    "platform"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.idempotency_records Model.init henüz uygulanmadı"); }
