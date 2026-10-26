/** TASARIM_ADAYI: Teklif maliyet bileşenleri.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "quote_cost_components",
  "model": "QuoteCostComponents",
  "purpose": "Teklif maliyet bileşenleri",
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
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "amount",
      "type": "money",
      "nullable": false
    },
    {
      "name": "basis",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "quote_line_id",
      "target": "sales.quote_lines",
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
  "modelPath": "backend/src/models/sales-quote-cost-components.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel() { throw new PlannedFeatureError("sales.quote_cost_components Model.init henüz uygulanmadı"); }
