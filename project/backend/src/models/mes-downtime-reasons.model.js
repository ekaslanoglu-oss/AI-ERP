/** TASARIM_ADAYI: Planlı/plansız duruş nedenleri.
 * Uygulanmayacak (K-126): duruş nedenleri K-117'deki system.downtime_reasons tablosunda tutulur (kategori ve sistem rolü migration 20261222000400 ile eklendi);
 * mes.downtime_logs.reason_id o tabloya bağlıdır. Bu taslak tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "downtime_reasons",
  "model": "DowntimeReasons",
  "purpose": "Planlı/plansız duruş nedenleri",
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
      "name": "category",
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
  "modelPath": "backend/src/models/mes-downtime-reasons.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.downtime_reasons Model.init henüz uygulanmadı"); }
