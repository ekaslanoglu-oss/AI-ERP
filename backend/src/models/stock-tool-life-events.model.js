/** TASARIM_ADAYI: Takım ömür kullanım bileme geçmişi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "tool_life_events",
  "model": "ToolLifeEvents",
  "purpose": "Takım ömür kullanım bileme geçmişi",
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
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "minutes",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "item_id",
      "target": "stock.items",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "machine_id",
      "target": "system.machines",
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
  "modelPath": "backend/src/models/stock-tool-life-events.model.js",
  "ownerModules": [
    "stock"
  ]
});
export function defineModel() { throw new PlannedFeatureError("stock.tool_life_events Model.init henüz uygulanmadı"); }
