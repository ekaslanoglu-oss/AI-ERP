/** TASARIM_ADAYI: Banka/kasa hareketi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "bank_transactions",
  "model": "BankTransactions",
  "purpose": "Banka/kasa hareketi",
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
      "name": "amount",
      "type": "money",
      "nullable": false
    },
    {
      "name": "direction",
      "type": "text",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "external_reference",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "bank_account_id",
      "target": "accounting.bank_accounts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "payment_id",
      "target": "accounting.payments",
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
  "modelPath": "backend/src/models/accounting-bank-transactions.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.bank_transactions Model.init henüz uygulanmadı"); }
