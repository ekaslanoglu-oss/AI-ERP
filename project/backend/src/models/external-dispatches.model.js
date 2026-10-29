/** TASARIM_ADAYI: Fiziksel fason sevki.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "dispatches",
  "model": "Dispatches",
  "purpose": "Fiziksel fason sevki",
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
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "dispatched_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "order_id",
      "target": "external.orders",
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
  "modelPath": "backend/src/models/external-dispatches.model.js",
  "ownerModules": [
    "external"
  ]
});
export function defineModel() { throw new PlannedFeatureError("external.dispatches Model.init henüz uygulanmadı"); }
