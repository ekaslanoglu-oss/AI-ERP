/** TASARIM_ADAYI: Fatura miktar vergi fiyat satırı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "invoice_lines",
  "model": "InvoiceLines",
  "purpose": "Fatura miktar vergi fiyat satırı",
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
      "name": "description",
      "type": "text",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "unit_price",
      "type": "money",
      "nullable": false
    },
    {
      "name": "tax_rate",
      "type": "decimal",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "invoice_id",
      "target": "accounting.invoices",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "shipment_line_id",
      "target": "sales.shipment_lines",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "purchase_order_line_id",
      "target": "purchasing.order_lines",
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
  "modelPath": "backend/src/models/accounting-invoice-lines.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.invoice_lines Model.init henüz uygulanmadı"); }
