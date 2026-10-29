/** TASARIM_ADAYI: Onaylanmış kayıt sürümünün delili.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "signatures",
  "model": "Signatures",
  "purpose": "Onaylanmış kayıt sürümünün delili",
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
      "name": "entity_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "entity_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "entity_version",
      "type": "int",
      "nullable": false
    },
    {
      "name": "meaning",
      "type": "text",
      "nullable": false
    },
    {
      "name": "record_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "signed_at",
      "type": "time",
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
  "modelPath": "backend/src/models/quality-signatures.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.signatures Model.init henüz uygulanmadı"); }
