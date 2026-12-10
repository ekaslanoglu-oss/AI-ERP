/** TASARIM_ADAYI: Partition dışı kalıcı olay tekilleştirme.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "ingest_receipts",
  "model": "IngestReceipts",
  "purpose": "Partition dışı kalıcı olay tekilleştirme",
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
      "name": "seq",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "event_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "committed_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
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
  "modelPath": "backend/src/models/mes-ingest-receipts.model.js",
  "ownerModules": [
    "ingest"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.ingest_receipts Model.init henüz uygulanmadı"); }
