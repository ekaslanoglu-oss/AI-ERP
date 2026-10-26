/** TASARIM_ADAYI: İade kaynak sevk ve lot.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "return_lines",
  "model": "ReturnLines",
  "purpose": "İade kaynak sevk ve lot",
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
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "disposition",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "return_id",
      "target": "sales.returns",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "shipment_line_id",
      "target": "sales.shipment_lines",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "lot_id",
      "target": "stock.lots",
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
  "modelPath": "backend/src/models/sales-return-lines.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel() { throw new PlannedFeatureError("sales.return_lines Model.init henüz uygulanmadı"); }
