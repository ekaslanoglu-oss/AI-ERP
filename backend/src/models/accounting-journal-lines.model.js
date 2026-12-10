/** TASARIM_ADAYI: Borç alacak satırı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "journal_lines",
  "model": "JournalLines",
  "purpose": "Borç alacak satırı",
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
      "name": "debit",
      "type": "money",
      "nullable": false
    },
    {
      "name": "credit",
      "type": "money",
      "nullable": false
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "base_debit",
      "type": "money",
      "nullable": false
    },
    {
      "name": "base_credit",
      "type": "money",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "entry_id",
      "target": "accounting.journal_entries",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "account_id",
      "target": "accounting.accounts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "party_id",
      "target": "accounting.parties",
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
  "modelPath": "backend/src/models/accounting-journal-lines.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.journal_lines Model.init henüz uygulanmadı"); }
