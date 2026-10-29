/** TASARIM_ADAYI: Müşteri siparişi başlığı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "orders",
  "model": "Orders",
  "purpose": "Müşteri siparişi başlığı",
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
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "customer_po",
      "type": "text",
      "nullable": true
    },
    {
      "name": "order_date",
      "type": "date",
      "nullable": false
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "customer_id",
      "target": "sales.customers",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "quote_id",
      "target": "sales.quotes",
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
  "modelPath": "backend/src/models/sales-orders.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel() { throw new PlannedFeatureError("sales.orders Model.init henüz uygulanmadı"); }
