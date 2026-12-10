/** UYGULANDI: core.idempotency_records Model.init eşdeğeri. Tabloyu yalnız migration 20261102000100 oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// BIGINT kimlikleri string döndüren ortak alan tanımı.
import { idField } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz; kod-tasarım uyumu için).
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "idempotency_records",
  "model": "IdempotencyRecords",
  "purpose": "HTTP ve offline komut tekrar koruması",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "scope","type": "text","nullable": false},
    {"name": "key","type": "text","nullable": false},
    {"name": "request_hash","type": "text","nullable": false},
    {"name": "status","type": "text","nullable": false},
    {"name": "response_status","type": "int","nullable": true},
    {"name": "response_body","type": "json","nullable": true},
    {"name": "expires_at","type": "time","nullable": false}
  ],
  "relations": [],
  "constraints": [
    "UNIQUE (scope, key)",
    "key: 16–128 karakter [A-Za-z0-9_-]; request_hash: 64 karakter onaltılık SHA-256",
    "status 'processing' veya 'completed'; completed ise response_status zorunlu",
    "response_body en çok 64 KB"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7; api-and-security.md; constraints.md",
  "modelPath": "backend/src/models/core-idempotency-records.model.js",
  "ownerModules": ["platform"],
  "migration": "20261102000100-users-admin.js"
});
// IdempotencyRecord modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.IdempotencyRecord) return sequelize.models.IdempotencyRecord;
 // Sütun tanımları (migration ile birebir).
 return sequelize.define('IdempotencyRecord',{
  // BIGINT birincil anahtar (string döner).
  id:{...idField('id'),primaryKey:true,autoIncrement:true},
  // Kaydı oluşturan ve son güncelleyen kullanıcı.
  created_by:{...idField('created_by'),allowNull:true},
  updated_by:{...idField('updated_by'),allowNull:true},
  // İyimser kilit sürümü.
  version:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0,validate:{min:0}},
  // Anahtarın geçerli olduğu bağlam: kullanıcı + komut (ör. 'user:7:users.users.create').
  scope:{type:DataTypes.TEXT,allowNull:false,validate:{len:[1,200]}},
  // İstemcinin Idempotency-Key başlığı.
  key:{type:DataTypes.TEXT,allowNull:false,validate:{is:/^[A-Za-z0-9_-]{16,128}$/}},
  // İstek içeriğinin SHA-256 özeti (aynı anahtar başka içerikle gelirse 409).
  request_hash:{type:DataTypes.TEXT,allowNull:false,validate:{is:/^[a-f0-9]{64}$/}},
  // İşlem durumu.
  status:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['processing','completed']]}},
  // Saklanan ilk yanıtın HTTP kodu ve gövdesi.
  response_status:{type:DataTypes.INTEGER,allowNull:true},
  response_body:{type:DataTypes.JSONB,allowNull:true},
  // Bu zamandan sonra aynı anahtar yeni istek sayılır.
  expires_at:{type:DataTypes.DATE,allowNull:false},
 },{sequelize,schema:'core',tableName:'idempotency_records',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / core.idempotency_records tablosu (tekrar istek koruması).
 * Kritik POST komutları Idempotency-Key başlığı taşır (docs/v3/api-and-security.md). Kayıt, iş verisiyle aynı transaction'da
 * src/core/idempotency/execute.js tarafından ham SQL ile yazılır; bu model okuma, ilişki kaydı ve kontrol içindir.
 * Tekillik (scope, key) DB kısıtıyla sağlanır: eşzamanlı aynı anahtarlı ikinci istek, birincinin transaction'ı bitene kadar
 * bekler; birinci commit olursa saklanan yanıtı alır, geri alınırsa kendisi işlenir.
 * Yanıt gövdesi istemciye zaten dönmüş veridir; parola/belirteç içermez (presenter'lar bunu sağlar).
 * Süresi dolan kayıtlar aynı anahtar tekrar geldiğinde silinir; toplu temizlik işi (worker) henüz yoktur.
 */
