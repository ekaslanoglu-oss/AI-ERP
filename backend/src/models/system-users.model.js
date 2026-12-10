/** UYGULANDI: users Model.init eşdeğeri. Tabloyu yalnız migration oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar (id, created_by, updated_by, version), ID alanı üreticisi ve ortak model seçenekleri.
import { commonAttributes, idField, modelOptions } from './identity-common.js';
// Tablonun belge kataloğundaki tanımı; çalışma zamanında kullanılmaz, dokümantasyon/denetim içindir.
export const modelPlan = Object.freeze({
  // PostgreSQL şeması.
  "schema": "system",
  // Tablo adı.
  "table": "users",
  // Katalogdaki model adı.
  "model": "Users",
  // Tablonun amacı.
  "purpose": "Kullanıcı ve operatör kimliği",
  // Hangi sürümde yer aldığı.
  "phase": "V1",
  // Uygulama durumu: model ve migration yazıldı.
  "status": "MODEL_UYGULANDI",
  // Kayıtlar güncellenebilir (salt-ekleme tablosu değil).
  "immutable": false,
  // Birincil anahtar tipi.
  "primaryKey": "id BIGINT identity",
  // Her tabloda bulunan ortak sütunlar.
  "commonFields": [
    // Birincil anahtar.
    "id",
    // Oluşturulma zamanı.
    "created_at",
    // Oluşturan kullanıcı.
    "created_by",
    // Son güncelleme zamanı.
    "updated_at",
    // Son güncelleyen kullanıcı.
    "updated_by",
    // İyimser kilit sürümü.
    "version"
  // Ortak sütunlar sonu.
  ],
  // Tabloya özgü sütunlar.
  "fields": [
    // Giriş e-postası (zorunlu, tekil).
    {
      "name": "email",
      "type": "text",
      "nullable": false
    },
    // Parolanın scrypt özeti; düz parola asla saklanmaz.
    {
      "name": "password_hash",
      "type": "text",
      "nullable": false
    },
    // Ad soyad.
    {
      "name": "full_name",
      "type": "text",
      "nullable": false
    },
    // Personel sicil numarası (isteğe bağlı, tekil).
    {
      "name": "employee_no",
      "type": "text",
      "nullable": true
    },
    // Hesap etkin mi.
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    },
    // Bu zamana kadar hesap kilitli.
    {
      "name": "locked_until",
      "type": "time",
      "nullable": true
    },
    // Tablet/operatör PIN özeti (ileride).
    {
      "name": "pin_hash",
      "type": "text",
      "nullable": true
    },
    // İzin sürümü; rol/izin değişince artar ve eski oturumların izinleri geçersizleşir.
    {
      "name": "permission_version",
      "type": "int",
      "nullable": false
    },
    // Kullanıcının okuduğu bilgilendirme metni sürümü.
    {
      "name": "notice_version",
      "type": "text",
      "nullable": true
    },
    // Bilgilendirmenin okunma zamanı.
    {
      "name": "notice_read_at",
      "type": "time",
      "nullable": true
    },
    // Yönetici geçici parola verdiyse kullanıcı ilk girişte parolasını değiştirmek zorunda (migration 20261102000100).
    {
      "name": "must_change_password",
      "type": "bool",
      "nullable": false
    }
  // Sütunlar sonu.
  ],
  // Başka tabloya yabancı anahtar yok.
  "relations": [],
  // Katalogdaki genel kısıt notları.
  "constraints": [
    // Yabancı anahtarlar model değil migration ile kurulur.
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
  "modelPath": "backend/src/models/system-users.model.js",
  // Tablonun sahibi olan modül.
  "ownerModules": [
    // Kullanıcı yönetimi modülü.
    "users"
  // Sahip modüller sonu.
  ],
  // Tabloyu oluşturan migration.
  "migration": "20261029000100-create-system-identity.js",
  // Tabloyu değiştiren migration'lar (sırayla).
  "migrations": ["20261029000100-create-system-identity.js", "20261102000100-users-admin.js"]
// modelPlan sonu.
});
// User modelini bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
  // Model daha önce kaydedildiyse aynısı döner.
  if (sequelize.models.User) return sequelize.models.User;
  // system.users için ortak seçenekler.
  const options = modelOptions('users', sequelize);
  // Varsayılan sorgularda parola ve PIN özetleri hiç okunmaz.
  options.defaultScope = { attributes: { exclude: ['password_hash', 'pin_hash'] } };
  // Yalnız giriş doğrulamasında kullanılan, özetleri de getiren kapsam.
  options.scopes = { withCredentials: { attributes: {} } };

  // Sütun tanımlarıyla model oluşturulur.
  const model = sequelize.define('User', { ...commonAttributes(),
    // E-posta: zorunlu, tekil; kaydedilmeden önce boşluk kırpılıp küçük harfe çevrilir.
    email: { type: DataTypes.TEXT, allowNull: false, unique: true,
      // Atama sırasında normalleştirme (DB CHECK kısıtıyla aynı kural).
      set(value) { this.setDataValue('email', typeof value === 'string' ? value.trim().toLowerCase() : value); },
      // E-posta biçimi ve 3–254 karakter uzunluğu doğrulanır.
      validate: { isEmail: true, len: [3,254] } },
    // Parola özeti: zorunlu, 20–2048 karakter.
    password_hash: { type: DataTypes.TEXT, allowNull: false, validate: { len: [20,2048] } },
    // Ad soyad: zorunlu, yalnız boşluktan oluşamaz.
    full_name: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: true, notBlank(value) { if (!value?.trim()) throw new Error('Ad soyad boş olamaz.'); } } },
    // Sicil no: isteğe bağlı, verilirse tekil.
    employee_no: { type: DataTypes.TEXT, allowNull: true, unique: true },
    // Hesap etkinliği; varsayılan etkin.
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    // Kilit bitiş zamanı ve PIN özeti (ikisi de isteğe bağlı).
    locked_until: { type: DataTypes.DATE, allowNull: true }, pin_hash: { type: DataTypes.TEXT, allowNull: true },
    // İzin sürümü: en az 1, varsayılan 1.
    permission_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1 } },
    // Bilgilendirme sürümü ve okunma zamanı (isteğe bağlı).
    notice_version: { type: DataTypes.TEXT, allowNull: true }, notice_read_at: { type: DataTypes.DATE, allowNull: true },
    // Geçici parola verildiyse true; kullanıcı parolasını değiştirince false (varsayılan false).
    must_change_password: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // Sütunlar sonu; seçenekler uygulanır.
  }, options);
  // JSON'a çevrilirken özetler her durumda çıkarılır (withCredentials ile okunmuş olsa bile).
  model.prototype.toJSON = function () {
    // Kaydın düz kopyası alınır.
    const data = { ...this.get({ plain: true }) };
    // Parola ve PIN özetleri silinir.
    delete data.password_hash; delete data.pin_hash;
    // Güvenli veri döner.
    return data;
  // toJSON sonu.
  };
  // Kayıtlı model döner.
  return model;
// defineModel sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / system.users tablosu (kimlik çekirdeği).
 * Ofis kullanıcıları ve atölye operatörlerinin kimliğidir; tüm denetim alanları (created_by/updated_by) bu tabloya bağlanır.
 * modelPlan: docs/v3 kataloğundaki tasarımın kopyasıdır, çalışma zamanında kullanılmaz; kod ile tasarım arasındaki uyumu
 * denetlemek içindir. defineModel: gerçek Sequelize modelidir; tabloyu migration 20261029000100 oluşturur.
 * Gizlilik: password_hash ve pin_hash varsayılan sorgularda hiç okunmaz; yalnız giriş doğrulaması withCredentials
 * kapsamıyla okur. toJSON yine de özetleri siler; özetin API yanıtına sızması iki katmanda engellenir.
 * permission_version: rol/izin değiştiğinde artırılır; eski izinlerle açılmış tüm oturumlar bir sonraki istekte geçersizleşir.
 * active ve locked_until hesabı giriş ve oturum kontrolünde devre dışı bırakır.
 * must_change_password (migration 20261102000100): yönetici geçici parola verdiğinde true olur; kullanıcı parolasını
 * değiştirene kadar izin gerektiren bütün uçlar 403 PASSWORD_CHANGE_REQUIRED döner (auth/policies.js).
 */
