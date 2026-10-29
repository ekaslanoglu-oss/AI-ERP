/** TASARIM_ADAYI: Mamul ile tüketilen lot miktar bağı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "lot_genealogy",
  "model": "LotGenealogy",
  "purpose": "Mamul ile tüketilen lot miktar bağı",
  "phase": "V1",
  "status": "TASARIM_ADAYI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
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
      "field": "input_lot_id",
      "target": "stock.lots",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "output_lot_id",
      "target": "stock.lots",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "work_order_id",
      "target": "production.work_orders",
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
  "modelPath": "backend/src/models/stock-lot-genealogy.model.js",
  "ownerModules": [
    "stock"
  ]
});
export function defineModel() { throw new PlannedFeatureError("stock.lot_genealogy Model.init henüz uygulanmadı"); }
