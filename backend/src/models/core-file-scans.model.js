/** TASARIM_ADAYI: Dosya tarama sonucu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "file_scans",
  "model": "FileScans",
  "purpose": "Dosya tarama sonucu",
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
      "name": "scanner",
      "type": "text",
      "nullable": false
    },
    {
      "name": "result",
      "type": "text",
      "nullable": false
    },
    {
      "name": "scanned_at",
      "type": "time",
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
  "modelPath": "backend/src/models/core-file-scans.model.js",
  "ownerModules": [
    "files"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.file_scans Model.init henüz uygulanmadı"); }
