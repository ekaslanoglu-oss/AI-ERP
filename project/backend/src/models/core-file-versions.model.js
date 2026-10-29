/** TASARIM_ADAYI: İçerik sürümü ve özel depo anahtarı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "file_versions",
  "model": "FileVersions",
  "purpose": "İçerik sürümü ve özel depo anahtarı",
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
      "name": "version_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "driver",
      "type": "text",
      "nullable": false
    },
    {
      "name": "storage_key",
      "type": "text",
      "nullable": false
    },
    {
      "name": "sha256",
      "type": "text",
      "nullable": false
    },
    {
      "name": "mime",
      "type": "text",
      "nullable": false
    },
    {
      "name": "size",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "scan_status",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "file_id",
      "target": "core.files",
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
  "modelPath": "backend/src/models/core-file-versions.model.js",
  "ownerModules": [
    "files"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.file_versions Model.init henüz uygulanmadı"); }
