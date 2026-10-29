/** TASARIM_ADAYI: Günlük vardiya bazlı OEE özeti.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "machine_oee_daily",
  "model": "MachineOeeDaily",
  "purpose": "Günlük vardiya bazlı OEE özeti",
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
      "name": "day",
      "type": "date",
      "nullable": false
    },
    {
      "name": "availability",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "performance",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "quality",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "oee",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "calculation_version",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "machine_id",
      "target": "system.machines",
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
  "modelPath": "backend/src/models/mes-machine-oee-daily.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.machine_oee_daily Model.init henüz uygulanmadı"); }
