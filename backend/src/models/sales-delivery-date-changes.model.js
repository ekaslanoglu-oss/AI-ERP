/** TASARIM_ADAYI: Orijinal termini koruyan değişiklik izi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "delivery_date_changes",
  "model": "DeliveryDateChanges",
  "purpose": "Orijinal termini koruyan değişiklik izi",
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
      "name": "old_date",
      "type": "date",
      "nullable": false
    },
    {
      "name": "new_date",
      "type": "date",
      "nullable": false
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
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
  "modelPath": "backend/src/models/sales-delivery-date-changes.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel() { throw new PlannedFeatureError("sales.delivery_date_changes Model.init henüz uygulanmadı"); }
