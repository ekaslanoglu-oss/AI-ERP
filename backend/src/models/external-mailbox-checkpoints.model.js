/** TASARIM_ADAYI: IMAP kalıcı okuma sınırı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "external",
  "table": "mailbox_checkpoints",
  "model": "MailboxCheckpoints",
  "purpose": "IMAP kalıcı okuma sınırı",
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
      "name": "mailbox",
      "type": "text",
      "nullable": false
    },
    {
      "name": "uid_validity",
      "type": "text",
      "nullable": false
    },
    {
      "name": "last_uid",
      "type": "bigint",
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
  "modelPath": "backend/src/models/external-mailbox-checkpoints.model.js",
  "ownerModules": [
    "external"
  ]
});
export function defineModel() { throw new PlannedFeatureError("external.mailbox_checkpoints Model.init henüz uygulanmadı"); }
