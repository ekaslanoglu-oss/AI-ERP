/** TASARIM_ADAYI: Gelen giden mesaj delili.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "process_emails",
  "model": "ProcessEmails",
  "purpose": "Gelen giden mesaj delili",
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
      "name": "direction",
      "type": "text",
      "nullable": false
    },
    {
      "name": "message_id",
      "type": "text",
      "nullable": true
    },
    {
      "name": "mailbox_uid",
      "type": "text",
      "nullable": true
    },
    {
      "name": "subject_key",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "order_id",
      "target": "external.orders",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "body_version_id",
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
  "modelPath": "backend/src/models/external-process-emails.model.js",
  "ownerModules": [
    "external"
  ]
});
export function defineModel() { throw new PlannedFeatureError("external.process_emails Model.init henüz uygulanmadı"); }
