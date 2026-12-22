> Geçmiş 10.10.7 sürümü belgesi. 10.10.11 için proje kökündeki KURULUM-10.10.11.md ve FINAL-10.10.11.md geçerlidir; burada geçen eski test sayıları ve ekranlar bu son sürümün kabul kanıtı değildir.

# ADMASOL · Veri güvenliği merkezi 10.10.7 Final

22 Aralık 2026 · Temel kaynak: project(6).zip. 10.11 React Router navigasyonu korunur.

## Güncelleme (önerilen yol)

1. Çalışan proje klasörünün ve konfigürasyonun mevcut kopyasını güvenli konuma alın. Devam eden yedekleme, kurtarma veya bakım işlemi bitmeden dağıtım yapmayın.
2. Yama ZIP'indeki project klasörünü mevcut project klasörüne birleştirin. Eşleşen kaynak dosyalarını değiştirin, diğer dosyaları silmeyin. Yama .env veya veri dosyası içermez.
3. VS Code terminalinde frontend klasörüne girin. Node.js 24 ile aşağıdaki komutları çalıştırın.

    npm ci
    node --test tests/*.test.js
    npm run build

4. Geliştirme sunucusuyla test ediyorsanız mevcut geliştirme sürecini durdurup yeniden başlatın.

    npm run dev

5. Windows yerel hizmet veya kurtarma çalışma alanı ile çalışıyorsanız güncel frontend/dist çıktısı yüklenmelidir. Kurulumunuza uygun mevcut hizmet dağıtım sürecini izleyin. Önce test ortamında doğrulayın.
6. Mevcut backend ve PostgreSQL bağlantı ayarları, görev zamanlayıcısı, şifreleme anahtarı ve yedek konumları aynen kalır. Bu pakette backend kaynak değişikliği, DB migration, yeni npm bağımlılığı yoktur.

## Tam kaynak ZIP'i

Tam kaynak arşivinde yüklenen project(6).zip'in proje kaynakları, belgeleri, Recovery Tool ve gerekli Windows hizmet uygulaması, güncel frontend derlemesi ve yeni UI bulunur. node_modules, özel .env dosyaları, kişisel veritabanı/yedek/anahtar konumları ve eski derleme çıktıları dahil değildir. Mevcut kurulumun .env'lerini, şifreleme anahtarlarını, yapılandırma dosyalarını, harici veri dizinlerini koruyun; örnek .env dosyalarını canlı ayarların üzerine yazmayın. Tam kaynakta frontend ve backend için npm ci çalıştırın. Mevcut kurulumda yama daha az değişiklik içerir.

## Geri alma

Eski kaynak ve frontend/dist kopyasını geri alın. Bu sürüm veritabanı şemasını değiştirmez. UI yamasını geri almak, bir kullanıcının gerçekten başlattığı kurtarma veya aktif sistem geçişini geri almaz; bunlar kendi yetkili sistem yönetimi prosedürleriyle ele alınır.

## Sık karşılaşılan sorunlar

- react-router bulunamadı: frontend klasöründe npm ci çalıştırıp geliştirme sunucusunu yeniden başlatın.
- F5 veya doğrudan /erp/... adresinde 404: kurulumun SPA fallback ayarını (Netlify veya yerel Windows host) koruyun; /erp/* index.html'e yönlendirilmeli, /api ve /assets farklı işlenmelidir.
- Kurtarma altyapısı doğrulanamadı: özel kurtarma rolü/izni, izolasyon ayarları, yerel hizmet ve son hata için IT ile kontrol edin. Koruma kontrollerini devre dışı bırakmayın.
- İşlem sonucu belirsiz: aynı kritik işlemi körlemesine tekrar göndermeyin. Önce geçmiş ve güncel sistem durumunu kontrol edin.
- Canlı ortamda gerçek kabul: iş verilerine dokunmadan önce yedeği doğrula ve kurtarmaya seç akışını sınayın. Ayrı kurtarma ve geçiş testlerini özel test ortamında ve yetkili planla gerçekleştirin.

## Testleri tekrar çalıştırma

Frontend: node --test tests/*.test.js

Backend: node --test tests/unit/*.test.js

Recovery Tool (proje kökünden): node --test tools/admasol-recovery/test/*.test.mjs

Testleri müşteri .env değerleri olmadan izole kopyada çalıştırın. Backend birim testleri gerçek müşteri veritabanına bağlanmak için değildir.

Tarayıcı kabul testi: Python Playwright ve Chromium gerekir. Testin tamamı örnek veriler kullanır. Frontend klasöründen göreli /api/v1 ile üretim derlemesi yapıp aşağıdaki preview sunucusunu açın.

    npm run preview -- --host 127.0.0.1 --port 4689 --strictPort

İkinci terminalde frontend klasöründen:

    python tests/browser/backup_center.py

Standart Playwright Chromium yoksa python -m playwright install chromium. İsteğe bağlı CHROME değişkeni ayrı Chromium çalıştırılabilir dosyasını gösterir; SCREENS mevcut bir klasörü gösterirse örnek ekranları kaydeder. Test tüm API isteklerini taklit eder, dış adreslere istek göndermez. Test parolası, firma ve arşiv içeriği tamamen sentetiktir.
