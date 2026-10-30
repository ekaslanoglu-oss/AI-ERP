// Sequelize sınıfı; model tanımlarını kaydetmek için gerekli.
import { Sequelize } from 'sequelize';
// Uygulanmış tüm modelleri ve ilişkilerini kaydeden merkezi fonksiyon.
import { initModels } from '../src/models/index.js';
// Bağlantı açılmaz; model tanımı ve association kaydı kontrol edilir.
const connection = new Sequelize('postgresql://model_check@localhost/model_check', { dialect: 'postgres', logging: false });
// Modeller sahte bağlantıya kaydedilir; tanım hatası varsa burada patlar.
const models = initModels(connection);
// Başarıyla doğrulanan model adları yazdırılır.
console.log('DB bağlantısı açılmadan doğrulanan modeller: ' + Object.keys(models).join(', '));
// Hiç açılmamış bağlantı havuzu temizlenir, süreç kapanabilir.
await connection.close();

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Geliştirici aracı / CI kontrolü (npm run models:check).
 * Veritabanına bağlanmadan tüm uygulanmış modellerin ve ilişkilerin hatasız kaydedilebildiğini doğrular.
 * Model tanımında yazım hatası, çakışan ilişki adı veya yanlış alan tipi gibi sorunları DB kurulmadan yakalar.
 * Mimari kural "model ve migration birlikte gözden geçirilir" gereği yeni model eklenince bu komut da geçmelidir.
 * DB'ye dokunmadığı için CI hattında ve geliştirici makinesinde güvenle çalıştırılabilir.
 */
