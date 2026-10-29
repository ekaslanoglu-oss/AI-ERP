/** TASARIM_ADAYI: Teklif parça metni veya revizyon bağı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "quote_lines",
  "model": "QuoteLines",
  "purpose": "Teklif parça metni veya revizyon bağı",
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
      "name": "part_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "part_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "revision_text",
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
    }
  ],
  "relations": [
    {
      "field": "quote_id",
      "target": "sales.quotes",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_revision_id",
      "target": "production.part_revisions",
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
  "modelPath": "backend/src/models/sales-quote-lines.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel() { throw new PlannedFeatureError("sales.quote_lines Model.init henüz uygulanmadı"); }
