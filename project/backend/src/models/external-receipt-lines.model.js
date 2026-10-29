/** TASARIM_ADAYI: Dönüş ve kalite karar miktarları.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "receipt_lines",
  "model": "ReceiptLines",
  "purpose": "Dönüş ve kalite karar miktarları",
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
      "name": "received_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "accepted_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "rejected_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "lost_qty",
      "type": "decimal",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "receipt_id",
      "target": "external.receipts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "dispatch_line_id",
      "target": "external.dispatch_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "inspection_id",
      "target": "quality.inspections",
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
  "modelPath": "backend/src/models/external-receipt-lines.model.js",
  "ownerModules": [
    "external"
  ]
});
export function defineModel() { throw new PlannedFeatureError("external.receipt_lines Model.init henüz uygulanmadı"); }
