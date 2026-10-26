/** TASARIM_ADAYI: Aylık bölümlü ham tezgah olayları.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "machine_events",
  "model": "MachineEvents",
  "purpose": "Aylık bölümlü ham tezgah olayları",
  "phase": "V2",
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
      "name": "event_id",
      "type": "uuid",
      "nullable": false
    },
    {
      "name": "seq",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "received_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "payload",
      "type": "json",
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
      "field": "stream_id",
      "target": "mes.edge_streams",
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
  "modelPath": "backend/src/models/mes-machine-events.model.js",
  "ownerModules": [
    "ingest"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.machine_events Model.init henüz uygulanmadı"); }
