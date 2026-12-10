/** TASARIM_ADAYI: Onaylı sürümlü muhasebe eşleme.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "account_mappings",
  "model": "AccountMappings",
  "purpose": "Onaylı sürümlü muhasebe eşleme",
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
      "name": "event_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "posting_kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "revision",
      "type": "int",
      "nullable": false
    },
    {
      "name": "valid_from",
      "type": "date",
      "nullable": false
    },
    {
      "name": "rule",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "debit_account_id",
      "target": "accounting.accounts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "credit_account_id",
      "target": "accounting.accounts",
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
  "modelPath": "backend/src/models/accounting-account-mappings.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.account_mappings Model.init henüz uygulanmadı"); }
