// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar, ID alanı üreticisi ve ortak model seçenekleri.
import { commonAttributes,idField,modelOptions } from './identity-common.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan=Object.freeze({
  // PostgreSQL şeması.
  "schema": "system",
  // Tablo adı.
  "table": "login_attempts",
  // Katalogdaki model adı.
  "model": "LoginAttempts",
  // Tablonun amacı.
  "purpose": "Giriş denemesi ve sınırlama",
  // Hangi sürümde yer aldığı.
  "phase": "V1",
  // Uygulama durumu: model ve migration yazıldı.
  "status": "MODEL_UYGULANDI",
  // Salt-ekleme tablosu: kayıtlar güncellenmez.
  "immutable": true,
  // Birincil anahtar tipi.
  "primaryKey": "id BIGINT identity",
  // Güncellenmediği için yalnız oluşturma alanları var.
  "commonFields": [
    // Birincil anahtar.
    "id",
    // Oluşturulma zamanı.
    "created_at",
    // Oluşturan kullanıcı.
    "created_by"
  // Ortak sütunlar sonu.
  ],
  // Tabloya özgü sütunlar.
  "fields": [
    // Denenen e-postanın özeti (e-posta düz metin tutulmaz).
    {
      "name": "subject_hash",
      "type": "text",
      "nullable": false
    },
    // Deneme zamanı.
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    },
    // Sonuç (başarılı/başarısız).
    {
      "name": "outcome",
      "type": "text",
      "nullable": false
    },
    // İstemci IP adresinin özeti (IP düz metin tutulmaz).
    {
      "name": "ip_hash",
      "type": "text",
      "nullable": false
    }
  // Sütunlar sonu.
  ],
  // Başka tabloya yabancı anahtar yok.
  "relations": [],
  // Katalogdaki genel kısıt notları.
  "constraints": [
    // Yabancı anahtarlar migration ile kurulur.
    "FK alanları migration ile kurulacak",
    // Tekillik kuralları kısıt kataloğundan gelir.
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    // Miktar/para kuralları domain sözleşmesinden gelir.
    "Miktar/para doğrulaması domain sözleşmesine göre"
  // Kısıt notları sonu.
  ],
  // Tasarımın dayandığı kaynak belge sayfaları.
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  // Bu dosyanın yolu.
  "modelPath": "backend/src/models/system-login-attempts.model.js",
  // Tablonun sahibi olan modül.
  "ownerModules": [
    // Kimlik doğrulama modülü.
    "auth"
  // Sahip modüller sonu.
  ],
  // Tabloyu oluşturan migration.
  "migration": "20261029000200-create-auth-sessions.js"
// modelPlan sonu.
});
// LoginAttempt modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 // Model daha önce kaydedildiyse aynısı döner.
 if(sequelize.models.LoginAttempt) return sequelize.models.LoginAttempt;
 // Sütun tanımlarıyla model oluşturulup döndürülür.
 return sequelize.define('LoginAttempt',{
 // Birincil anahtar: otomatik artan BIGINT.
 id:{...idField('id'),primaryKey:true,autoIncrement:true},
 // Oluşturan kullanıcı (isteğe bağlı).
 created_by:{...idField('created_by'),allowNull:true},
 // E-posta özeti: zorunlu.
 subject_hash:{type:DataTypes.TEXT,allowNull:false},
 // Deneme zamanı; varsayılan şimdi.
 occurred_at:{type:DataTypes.DATE,allowNull:false,defaultValue:DataTypes.NOW},
 // Sonuç: zorunlu.
 outcome:{type:DataTypes.TEXT,allowNull:false},
 // IP özeti: zorunlu.
 ip_hash:{type:DataTypes.TEXT,allowNull:false}
 // system şeması; yalnız created_at var, updated_at yok (kayıt güncellenmez).
 },{sequelize,schema:'system',tableName:'login_attempts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / system.login_attempts tablosu (kaba kuvvet saldırısı koruması).
 * Her giriş denemesi ve sonucu salt-ekleme (immutable) olarak kaydedilir; kayıt güncellenmez, updated_at yoktur.
 * Gizlilik: e-posta ve IP düz metin tutulmaz; AUTH_SECRET ile HMAC özetlenir (subject_hash, ip_hash).
 * Hız sınırı bu tablodan sayılır: son 15 dakikada hesap başına 10, IP başına 50 deneme. Sayaç bellekte değil DB'de olduğu
 * için birden çok API sunucusu çalışsa da sınır ortaktır. Tabloyu migration 20261029000200 oluşturur.
 */
