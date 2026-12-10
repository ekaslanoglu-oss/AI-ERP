/** TASARIM_ADAYI: Son kabul edilen makine durumu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "machine_state",
  "model": "MachineState",
  "purpose": "Son kabul edilen makine durumu",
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
      "name": "state",
      "type": "text",
      "nullable": false
    },
    {
      "name": "since",
      "type": "time",
      "nullable": false
    },
    {
      "name": "last_event_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "last_seq",
      "type": "bigint",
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
    },
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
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
  "modelPath": "backend/src/models/mes-machine-state.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.machine_state Model.init henüz uygulanmadı"); }
