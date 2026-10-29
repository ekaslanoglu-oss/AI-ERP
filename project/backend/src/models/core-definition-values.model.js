/** TASARIM_ADAYI: Katalog değeri.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "definition_values",
  "model": "DefinitionValues",
  "purpose": "Katalog değeri",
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
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "sort_order",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "list_id",
      "target": "core.definition_lists",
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
  "modelPath": "backend/src/models/core-definition-values.model.js",
  "ownerModules": [
    "settings"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.definition_values Model.init henüz uygulanmadı"); }
