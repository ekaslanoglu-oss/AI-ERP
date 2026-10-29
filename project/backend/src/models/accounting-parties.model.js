/** TASARIM_ADAYI: Ortak ticari taraf kimliği; V1 ana veri.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "parties",
  "model": "Parties",
  "purpose": "Ortak ticari taraf kimliği; V1 ana veri",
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
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "legal_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "country_code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "tax_id",
      "type": "text",
      "nullable": true
    },
    {
      "name": "active",
      "type": "bool",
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
  "modelPath": "backend/src/models/accounting-parties.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.parties Model.init henüz uygulanmadı"); }
