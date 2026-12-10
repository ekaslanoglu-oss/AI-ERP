/** TASARIM_ADAYI: Tezgah bağlayıcı erişim ayarı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "machine_connections",
  "model": "MachineConnections",
  "purpose": "Tezgah bağlayıcı erişim ayarı",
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
      "name": "connector",
      "type": "text",
      "nullable": false
    },
    {
      "name": "address",
      "type": "json",
      "nullable": false
    },
    {
      "name": "poll_ms",
      "type": "int",
      "nullable": false
    },
    {
      "name": "enabled",
      "type": "bool",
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
      "field": "device_id",
      "target": "mes.edge_devices",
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
  "modelPath": "backend/src/models/mes-machine-connections.model.js",
  "ownerModules": [
    "ingest"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.machine_connections Model.init henüz uygulanmadı"); }
