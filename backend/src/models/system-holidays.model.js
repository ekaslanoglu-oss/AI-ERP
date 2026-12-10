/** TASARIM_ADAYI: Tatil ve istisnai çalışma günleri.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "holidays",
  "model": "Holidays",
  "purpose": "Tatil ve istisnai çalışma günleri",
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
      "name": "day",
      "type": "date",
      "nullable": false
    },
    {
      "name": "is_working",
      "type": "bool",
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
      "field": "calendar_id",
      "target": "system.work_calendars",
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
  "modelPath": "backend/src/models/system-holidays.model.js",
  "ownerModules": [
    "machines"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.holidays Model.init henüz uygulanmadı"); }
