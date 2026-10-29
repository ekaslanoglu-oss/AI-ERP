/** TASARIM_ADAYI: Rapor üretimi ve çıktı erişimi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "report_jobs",
  "model": "ReportJobs",
  "purpose": "Rapor üretimi ve çıktı erişimi",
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
      "name": "report_code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "filters",
      "type": "json",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "progress",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "requester_id",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "output_file_id",
      "target": "core.files",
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
  "modelPath": "backend/src/models/core-report-jobs.model.js",
  "ownerModules": [
    "reports"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.report_jobs Model.init henüz uygulanmadı"); }
