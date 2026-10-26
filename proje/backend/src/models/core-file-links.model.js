/** TASARIM_ADAYI: Belgenin iş kaydına bağlantısı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "file_links",
  "model": "FileLinks",
  "purpose": "Belgenin iş kaydına bağlantısı",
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
      "name": "relation",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "file_version_id",
      "target": "core.file_versions",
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
  "modelPath": "backend/src/models/core-file-links.model.js",
  "ownerModules": [
    "files"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.file_links Model.init henüz uygulanmadı"); }
