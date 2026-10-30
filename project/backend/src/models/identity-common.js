// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// DB BIGINT değerleri JSON'a string olarak taşınır; Number'a dönüştürülmez.
export const idField = name => ({ type: DataTypes.BIGINT, allowNull: false,
  // Okunurken değer string'e çevrilir (JS Number 2^53 üstünde hassasiyet kaybeder); null aynen kalır.
  get() { const value = this.getDataValue(name); return value == null ? value : String(value); } });
// Tüm kimlik tablolarında ortak alanlar: id, oluşturan, güncelleyen, sürüm.
export function commonAttributes() {
  // Birincil anahtar: DB tarafından otomatik artan BIGINT.
  return { id: { ...idField('id'), primaryKey: true, autoIncrement: true },
    // Kaydı oluşturan kullanıcı ID'si (boş olabilir).
    created_by: { ...idField('created_by'), allowNull: true },
    // Kaydı son güncelleyen kullanıcı ID'si (boş olabilir).
    updated_by: { ...idField('updated_by'), allowNull: true },
    // İyimser kilitleme sayacı; eşzamanlı güncellemede çakışmayı yakalar.
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  // Alan nesnesi sonu.
  };
// commonAttributes sonu.
}
// Ortak model seçenekleri: system şeması ve sabit tablo adı.
export const modelOptions = (tableName, sequelize) => ({ sequelize, schema: 'system', tableName,
  // Tablo adı çoğullaştırılmaz; zaman damgası sütunları snake_case; version iyimser kilit sütunu.
  freezeTableName: true, timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at', version: 'version' });

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / ortak alan ve seçenek tanımları.
 * Tüm tablolarda tekrar eden standart sütunları tek yerde tanımlar: id, created_by, updated_by, version
 * (created_at/updated_at Sequelize zaman damgalarıyla gelir).
 * Mimari karar: BIGINT kimlikler API'de string taşınır; JavaScript Number 2^53 üstünde hassasiyet kaybettiği için
 * idField okuma sırasında değeri string'e çevirir.
 * version sütunu iyimser kilitlemedir: aynı kaydı iki kullanıcı eşzamanlı güncellerse eski sürümle yazan reddedilir.
 * modelOptions şimdilik system şemasına sabittir; diğer şemalar (production, stock vb.) uygulanırken genelleştirilecektir.
 */
