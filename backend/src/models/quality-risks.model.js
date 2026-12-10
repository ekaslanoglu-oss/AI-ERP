/** TASARIM_ADAYI: Risk ve azaltıcı eylem.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "risks",
  "model": "Risks",
  "purpose": "Risk ve azaltıcı eylem",
  "phase": "V2",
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
      "name": "title",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": false
    },
    {
      "name": "likelihood",
      "type": "int",
      "nullable": false
    },
    {
      "name": "impact",
      "type": "int",
      "nullable": false
    },
    {
      "name": "action",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "review_date",
      "type": "date",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "owner_id",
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
  "modelPath": "backend/src/models/quality-risks.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.risks Model.init henüz uygulanmadı"); }
