/** TASARIM_ADAYI: Vardiya giriş çıkış kaydı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "attendance",
  "model": "Attendance",
  "purpose": "Vardiya giriş çıkış kaydı",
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
      "name": "arrived_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "left_at",
      "type": "time",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "shift_id",
      "target": "mes.shifts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "user_id",
      "target": "system.users",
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
  "modelPath": "backend/src/models/mes-attendance.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.attendance Model.init henüz uygulanmadı"); }
