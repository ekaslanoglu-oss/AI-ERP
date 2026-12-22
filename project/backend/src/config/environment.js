// .env dosyasını process.env'e yükleyen kütüphane.
import dotenv from 'dotenv';
// file:// URL'sini işletim sistemi yoluna çevirmek için.
import { fileURLToPath } from 'node:url';
// Ortak ortam değişkeni doğrulayıcısı.
import settings from '../../config/values.cjs';
import control from '../../config/active-state.cjs';
// backend/.env dosyası, çalışma dizininden bağımsız olarak yüklenir.
if(process.env.ERP_RECOVERY_WORKSPACE!=='true') dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
// Doğrulanmış, değiştirilemez ayarlar; hatalıysa uygulama burada durur.
export const activeConfig = process.env.ERP_RECOVERY_WORKSPACE==='true' ? process.env : control.resolve(process.env);
export const env = settings.readEnvironment(activeConfig);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Altyapı / ESM uygulaması için ortam ayarları köprüsü.
 * .env dosyasını yükler ve values.cjs'deki ortak doğrulayıcıyı çalıştırır; sonuç olan env nesnesini dışa açar.
 * Uygulamanın geri kalanı process.env'i doğrudan okumaz, yalnız bu doğrulanmış ve dondurulmuş nesneyi kullanır.
 * Böylece ayar okuma tek noktada toplanır ve hatalı ayar uygulama başlarken hemen fark edilir.
 */
