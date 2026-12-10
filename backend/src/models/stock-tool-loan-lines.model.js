/** TASARIM_ADAYI: Zimmet takım kalemi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "tool_loan_lines",
  "model": "ToolLoanLines",
  "purpose": "Zimmet takım kalemi",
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
      "name": "return_condition",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "loan_id",
      "target": "stock.tool_loans",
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
      "field": "asset_id",
      "target": "stock.serialized_assets",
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
  "modelPath": "backend/src/models/stock-tool-loan-lines.model.js",
  "ownerModules": [
    "stock"
  ]
});
export function defineModel() { throw new PlannedFeatureError("stock.tool_loan_lines Model.init henüz uygulanmadı"); }
