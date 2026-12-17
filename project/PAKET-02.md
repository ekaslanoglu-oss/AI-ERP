# Paket 02 • Tanımlar menüsü

project(3).zip sürümüne uygulanır. Mevcut proje dizininin yedeğini alın. ZIP içeriğini frontend ve backend klasörlerinin bulunduğu köke açın. Paket 01 zaten kuruluysa yalnız Paket 02 yeterli. İki paketi birden içeren sürüm doğrudan orijinal ZIP üzerine uygulanabilir. Proje dosyaları dışında kurulu bağımlılık veya derleme çıktısı içermez. Migration, seed ve yeni izin gerektirmez.

## Kullanım ve kabul kontrolleri

- Tanımlar → Cari kartlar. accounting.parties.read kullanıcıları listeler ve detay görür. accounting.parties.create yeni cari ekler. accounting.parties.update ile adres, yetkili, vergi, kimlik ve etkinlik değiştirilebilir. Ortak cari değişiklikleri bağlı kayıtları etkiler. Yeni cari açmak kendiliğinden müşteri veya tedarikçi rolü oluşturmaz.
- Tanımlar → Parça kartları. production.parts.read ile parça bilgileri, revizyonlar ve son 100 sipariş kalemi görüntülenir. production.parts.update ile ad, malzeme önerisi, ham ölçü ve etkinlik güncellenir. Müşteri ve parça numarası sabit kalır. İlk kayıt yine sipariş onayından gelir.
- Oturumu yalnız okuma izniyle açın. Düzenleme kullanılamamalı. İkinci oturumdan aynı kartı değiştirip eski formu kaydettiğinizde sürüm çakışması beklenir. 26 kayıtla sayfa değişimi ve filtreyi sınayın.
- Satır silme kart kaydında uygulanır. Vazgeçmek için değişiklikleri kaydetmeden pencereyi kapatın.

## Testler ve kurulum

Birleşik çalışma kopyasında 104 backend ve 10 frontend testi geçti. Yeni beş form testi backend doğrulayıcılarıyla çalışır. 266 kaynak dosyası ayrıştırıldı. İki ekranın statik React çıktısı örnek verilerle sınandı. Tarayıcı etkileşimi ve gerçek kayıt denemesi yapılmadı.

Backend dizininde npm test ve npm run models:check, frontend dizininde node --test tests/card-data.test.js çalıştırılabilir. Node.js 22.12+ ve npm paketlerine erişim bulunan bir ortamda kökten node scripts/check-frontend-clean.mjs komutu geçici kopyada npm ci ve npm run build çalıştırır. Yerel .env ve kurulu bağımlılıklar kopyalanmaz. Geçici çıktı temizlenir. Bu komut dağıtım yapmaz.

Bu ortamda Linux Rollup paketi yoktu ve çevrimdışı npm önbelleği eksikti. Temiz derleme doğrulanmadı. PostgreSQL entegrasyon testi için proje ayrı bir *_test veritabanı gerektirir. Testler şemaları sıfırladığı için yalnızca atılabilir test veritabanı kullanılmalıdır. Canlı ortam değiştirilmedi.
