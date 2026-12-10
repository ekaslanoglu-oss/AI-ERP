# Test sonuçları — 29 Ekim 2026

## Geçen kontroller
- 14 birim/HTTP testi: yapılandırma, parola hash/karşılaştırma, cookie ayarları, model/ilişki kaydı, yetki politikası, girdi doğrulama, sağlık ve hata yanıtları.
- 12 SQL/HTTP entegrasyon senaryosu: 8 auth + 4 önceki temel senaryo. Node çıktısındaki 14 test sayısı iki üst test grubunu da içerir.
- İlk yönetici CLI'sı gerçek etkileşimli pseudo-terminalde çalıştırıldı; parola ekranda görünmedi, hesap oluştu.
- Chromium + Playwright + çalışan Express API + geçici PostgreSQL motoru: yanlış parola, başarılı giriş, /me, HttpOnly, localStorage/sessionStorage boşluğu, yenileme sonrası oturum, izin kataloğu, çıkış ve tekrar yenileme geçti.
- 1440px ve 390px viewport kontrolü: mobil yatay taşma yok, JavaScript pageerror yok. Masaüstü giriş/hesap görüntüleri görsel olarak incelendi.
- Frontend production build geçti.
- 19 ilgili JavaScript dosyasında sözdizimi kontrolü geçti.
- package.json ve package-lock.json sürümleri eşleşiyor.

## Entegrasyon senaryoları
1. İlk yönetici + rol + izin oluşturma; ikinci bootstrap reddi.
2. Login JSON'unda parola/token olmaması ve /me ile oturum doğrulama.
3. Yanlış parola, olmayan hesap ve pasif hesapta aynı genel hata.
4. İzin verilmeyen Origin veya eksik özel header ile POST reddi.
5. Güncel izin kontrolü; izin kaldırılınca 403; rol adına göre bypass olmaması.
6. permission_version, mutlak süre ve boşta kalma süresi nedeniyle oturum reddi.
7. Yeniden girişte eski cookie oturumunun iptali; tekrar logout güvenliği.
8. On birinci giriş denemesinin DB sayacıyla 429 alması.
9. Model ilişkileri ve parola alanının varsayılan sorgudan çıkarılması.
10. UNIQUE, FK ve CHECK kısıtları.
11. Eski sürümle model güncellemesinin reddi.
12. Transaction rollback sonrası yarım kayıt kalmaması.

## Tekrar çalıştırma
backend içinde npm test ve npm run models:check.
SQL testleri için uygulamadan ayrı, boş kullanıcı/rol/izin tabloları olan *_test veritabanı gerekir:
TEST_DATABASE_URL tanımla, NODE_ENV=test, ALLOW_TEST_DB_WRITES=1, ardından npm run test:integration.
Test, migration metadata ve giriş denemesi kayıtlarını bırakır; kendi yarattığı kullanıcı/rol/izin/oturum fixture'larını temizler.
Native PostgreSQL testini üretim DB üzerinde çalıştırma.

## Sınırlar
Test ortamı Node 24.22.1, Sequelize 6.37.8, Express 4.22.3.
SQL için PGlite PostgreSQL WASM + pg wire protocol kullanıldı. PGlite veya tarayıcı test araçları uygulamanın runtime bağımlılığına eklenmedi.
Tek bağlantılı test motoru, native PostgreSQL çoklu bağlantı yarışlarını doğrulamaz. Advisory-lock tasarımının çoklu instance yük denemesi yapılmadı.
Gerçek Neon, TLS, canlı Render proxy'si, Netlify/Render üçüncü taraf çerez davranışı, Windows terminali ve gerçek müşteri verisi test edilmedi.
Tarayıcı kontrolü yerel farklı portlarda aynı site üzerinde, normal tarayıcı web güvenliği açıkken yapıldı.
Bu belge penetrasyon testi veya tüm ERP'nin üretime hazır olduğu onayı değildir.
