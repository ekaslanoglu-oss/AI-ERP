/** TASARIM_ADAYI: Operasyon sırası ve süre hedefi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "routing_steps",
  "model": "RoutingSteps",
  "purpose": "Operasyon sırası ve süre hedefi",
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
      "name": "step_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "operation_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "is_external",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "setup_minutes",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "cycle_minutes",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "fai_required",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "routing_id",
      "target": "production.routings",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "machine_group_id",
      "target": "system.machine_groups",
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
  "modelPath": "backend/src/models/production-routing-steps.model.js",
  "ownerModules": [
    "production"
  ]
});
export function defineModel() { throw new PlannedFeatureError("production.routing_steps Model.init henüz uygulanmadı"); }
