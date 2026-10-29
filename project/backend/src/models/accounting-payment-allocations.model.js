/** TASARIM_ADAYI: Ödemenin faturalara dağılımı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "payment_allocations",
  "model": "PaymentAllocations",
  "purpose": "Ödemenin faturalara dağılımı",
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
    }
  ],
  "relations": [
    {
      "field": "payment_id",
      "target": "accounting.payments",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "invoice_id",
      "target": "accounting.invoices",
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
  "modelPath": "backend/src/models/accounting-payment-allocations.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.payment_allocations Model.init henüz uygulanmadı"); }
