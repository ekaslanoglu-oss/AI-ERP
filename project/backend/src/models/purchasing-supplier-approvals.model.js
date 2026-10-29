/** TASARIM_ADAYI: Özel proses onayı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_approvals",
  "model": "SupplierApprovals",
  "purpose": "Özel proses onayı",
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
      "name": "process_code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "valid_from",
      "type": "date",
      "nullable": false
    },
    {
      "name": "valid_until",
      "type": "date",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "certificate_version_id",
      "target": "core.file_versions",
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
  "modelPath": "backend/src/models/purchasing-supplier-approvals.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel() { throw new PlannedFeatureError("purchasing.supplier_approvals Model.init henüz uygulanmadı"); }
