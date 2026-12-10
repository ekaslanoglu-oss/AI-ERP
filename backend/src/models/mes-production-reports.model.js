/** TASARIM_ADAYI: Artımlı iyi/hurda/rework bildirimi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "production_reports",
  "model": "ProductionReports",
  "purpose": "Artımlı iyi/hurda/rework bildirimi",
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
      "name": "good_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "scrap_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "rework_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "client_mutation_id",
      "type": "uuid",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "run_id",
      "target": "mes.operation_runs",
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
  "modelPath": "backend/src/models/mes-production-reports.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.production_reports Model.init henüz uygulanmadı"); }
