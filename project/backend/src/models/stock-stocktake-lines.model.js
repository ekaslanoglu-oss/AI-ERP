/** TASARIM_ADAYI: Sayım miktarı ve farkı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "stocktake_lines",
  "model": "StocktakeLines",
  "purpose": "Sayım miktarı ve farkı",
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
      "name": "system_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "counted_qty",
      "type": "decimal",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "stocktake_id",
      "target": "stock.stocktakes",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "item_id",
      "target": "stock.items",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "lot_id",
      "target": "stock.lots",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "location_id",
      "target": "stock.locations",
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
  "modelPath": "backend/src/models/stock-stocktake-lines.model.js",
  "ownerModules": [
    "stock"
  ]
});
export function defineModel() { throw new PlannedFeatureError("stock.stocktake_lines Model.init henüz uygulanmadı"); }
