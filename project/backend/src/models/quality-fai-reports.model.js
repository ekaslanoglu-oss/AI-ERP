/** TASARIM_ADAYI: FAI rapor kimliği ve durumu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "fai_reports",
  "model": "FaiReports",
  "purpose": "FAI rapor kimliği ve durumu",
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
      "name": "fair_identifier",
      "type": "text",
      "nullable": false
    },
    {
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "form1",
      "type": "json",
      "nullable": false
    },
    {
      "name": "form2",
      "type": "json",
      "nullable": false
    },
    {
      "name": "form3",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "inspection_id",
      "target": "quality.inspections",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_revision_id",
      "target": "production.part_revisions",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "prepared_by",
      "target": "system.users",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "reviewed_by",
      "target": "system.users",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "approved_by",
      "target": "system.users",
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
  "modelPath": "backend/src/models/quality-fai-reports.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.fai_reports Model.init henüz uygulanmadı"); }
