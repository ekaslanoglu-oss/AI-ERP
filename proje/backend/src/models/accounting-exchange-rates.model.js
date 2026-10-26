/** TASARIM_ADAYI: Kaynak ve güne bağlı döviz kuru.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "exchange_rates",
  "model": "ExchangeRates",
  "purpose": "Kaynak ve güne bağlı döviz kuru",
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
      "name": "day",
      "type": "date",
      "nullable": false
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "rate",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "source",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/accounting-exchange-rates.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.exchange_rates Model.init henüz uygulanmadı"); }
