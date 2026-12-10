/** TASARIM_ADAYI: Sipariş kalemine teslim miktarı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "shipment_lines",
  "model": "ShipmentLines",
  "purpose": "Sipariş kalemine teslim miktarı",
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
    }
  ],
  "relations": [
    {
      "field": "shipment_id",
      "target": "sales.shipments",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "order_line_id",
      "target": "sales.order_lines",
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
  "modelPath": "backend/src/models/sales-shipment-lines.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel() { throw new PlannedFeatureError("sales.shipment_lines Model.init henüz uygulanmadı"); }
