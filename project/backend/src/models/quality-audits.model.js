/** TASARIM_ADAYI: İç dış kalite denetimi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "audits",
  "model": "Audits",
  "purpose": "İç dış kalite denetimi",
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
      "name": "type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "scope",
      "type": "text",
      "nullable": false
    },
    {
      "name": "planned_at",
      "type": "date",
      "nullable": false
    },
    {
      "name": "done_at",
      "type": "date",
      "nullable": true
    },
    {
      "name": "status",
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
  "modelPath": "backend/src/models/quality-audits.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.audits Model.init henüz uygulanmadı"); }
