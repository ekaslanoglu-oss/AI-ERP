/** TASARIM_ADAYI: Yevmiye fiş başlığı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "journal_entries",
  "model": "JournalEntries",
  "purpose": "Yevmiye fiş başlığı",
  "phase": "V3",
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
      "name": "date",
      "type": "date",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "source_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "source_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "posting_kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "mapping_version",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "period_id",
      "target": "accounting.periods",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "reversal_of_id",
      "target": "accounting.journal_entries",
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
  "modelPath": "backend/src/models/accounting-journal-entries.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.journal_entries Model.init henüz uygulanmadı"); }
