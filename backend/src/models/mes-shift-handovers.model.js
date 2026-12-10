/** TASARIM_ADAYI: Tamamlanmayan işin devir kaydı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "shift_handovers",
  "model": "ShiftHandovers",
  "purpose": "Tamamlanmayan işin devir kaydı",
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
      "name": "note",
      "type": "text",
      "nullable": false
    },
    {
      "name": "handed_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "from_shift_id",
      "target": "mes.shifts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "to_shift_id",
      "target": "mes.shifts",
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
  "modelPath": "backend/src/models/mes-shift-handovers.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.shift_handovers Model.init henüz uygulanmadı"); }
