/** TASARIM_ADAYI: Teklif malzeme fiyatı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_quote_lines",
  "model": "SupplierQuoteLines",
  "purpose": "Teklif malzeme fiyatı",
  "phase": "V2",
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
      "name": "unit_price",
      "type": "money",
      "nullable": false
    },
    {
      "name": "lead_days",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "quote_id",
      "target": "purchasing.supplier_quotes",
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
    }
  ],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/purchasing-supplier-quote-lines.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel() { throw new PlannedFeatureError("purchasing.supplier_quote_lines Model.init henüz uygulanmadı"); }
