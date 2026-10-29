/** TASARIM_ADAYI: Sabit kıymet kartı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "fixed_assets",
  "model": "FixedAssets",
  "purpose": "Sabit kıymet kartı",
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
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "acquired_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "purchase_value",
      "type": "money",
      "nullable": false
    },
    {
      "name": "method",
      "type": "text",
      "nullable": false
    },
    {
      "name": "useful_life_months",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "account_id",
      "target": "accounting.accounts",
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
  "modelPath": "backend/src/models/accounting-fixed-assets.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.fixed_assets Model.init henüz uygulanmadı"); }
