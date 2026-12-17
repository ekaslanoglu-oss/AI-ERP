# Paket 03 • Dış proses kayıp bakiyesi

## Kurulum

ADMASOL_Paket_03.zip, Paket 01 ve 02 uygulanmış project(3).zip içindir. ADMASOL_Paket_01_02_03.zip orijinal project(3).zip üzerine uygulanacak birleşik değişiklik paketidir. İkisinden birini kullanın. Tam proje içermezler.

1. Kod ve veritabanı yedeği alın. Paketi backend ve frontend klasörlerinin yanına açın. Test ortamında önce backend dizininde npm run db:migrate:status ile hedefi ve bekleyen migration listesini kontrol edin.
2. Önceki sürümün tüm migration’ları uygulanmışsa tek yeni dosya 20261214000100-dispatch-loss.js olmalı. npm run db:migrate ile uygulayın. Bu paket için ayrıca seed gerekmez. Yeni backend, migration sonrasında başlatılmalıdır.
3. Frontend’i kendi platformunuzun bağımlılıklarıyla derleyin. Geçici temiz derleme kontrolü proje kökünden node scripts/check-frontend-clean.mjs ile yapılabilir. Test ortamında uygulama hazır olma kontrolünü ve aşağıdaki senaryoyu doğrulayın.
4. İlk yetki system_admin rolüne eklenir. Diğer yetkili hesaplarda dış proses okuma veya GKK karar iznine ek olarak external.dispatches.close-loss iznini tanımlayın. Oturumu yenileyin.

## İşleyiş

Üretim → Dış proses → Dışarıdaki parçalar → Gönderim ayrıntısı → Kalanı kayıp olarak kapat. Kısmi dönüş otomatik kayıp oluşturmaz. Geçici eksiklik varsa gönderimi açık tutun. Yalnız kesinleşen son bakiyenin tamamı gerekçe ve kullanıcı onayıyla kapatılır. Kayıp, teslim alınmış veya GKK tarafından reddedilmiş ürün sayılmaz. Operasyonda tüketilmiş kabul edilir ve yeniden gönderime açılamaz. Gerçek dönüşlere ait GKK ve yarı mamul kontrolleri sürer.

Kapanış nedeni, zaman, kullanıcı ve kayıp miktarı saklanır. Denetim olayı external.dispatch.loss-closed. Yeni POST yolu /api/v1/external/dispatches/:id/actions/close-loss. Gövde version, quantity (ondalık metin), reason alanlarını içerir. İş emri ve gönderim kilitleri, sürüm kontrolü ve Idempotency-Key kullanılır.

Bu işlem kesin kapanıştır. Aynı gönderime sonradan dönüş alınamaz. Yanlışlıkla kapanan bir kaydı yeniden açma, ikame iş emri, tedarikçiye maliyet yansıtma veya sıfır sağlam adetli siparişi otomatik kapatma bu pakette yoktur. Kayıp kapatma sonraki kontrol ya da sevkiyat adımlarını atlamaz.

## Kabul örneği

100 gönderin, 98 dönüş kaydedin. Yetkisiz hesabın kapatma yapamadığını ve yetkili hesapta 2 adet açık kaldığını doğrulayın. 2 adedi gerekçeyle kapatın. Beklenen değerler 98 dönüş, 2 kayıp, 0 dışarıda. GKK beklerken sonraki adımda kullanılabilir miktar 0 olmalı. 98 kabulden sonra 98 depoda beklemeli. Yarı mamul çıkışından sonra yalnız çıkan miktar kullanılabilmeli. Geçmişte kayıp etiketi, gerekçe ve kapanış yapan kişi görünmeli.

## Test ve geri dönüş

111 backend ve 10 frontend otomatik testi geçti. Model kaydı kontrolü ve 266 frontend kaynak dosyasının sözdizimi kontrolü başarılı. backend/tests/integration/external.test.js içine ayrı senaryo eklendi. Test şemalarını sıfırlayan entegrasyon testlerini sadece ayrı, silinebilir bir *_test veritabanında çalıştırın. Bu ortamda PostgreSQL testi ve migration uygulanamadı. Linux için Rollup paketi eksik olduğundan Vite derlemesi ve tarayıcı kabulü doğrulanmadı.

Kayıp kaydı yoksa ve bu migration son sıradaysa test ortamında yeni uygulamayı durdurup backend dizininde npm exec -- sequelize-cli db:migrate:undo komutuyla yalnız son migration’ı geri alın ve önceki kodu yükleyin. Kayıp kaydı varsa geri alma veri kaybını engellemek için durur. Bu durumda önceki sürüm kayıpları açık adet sayacağı için ileri yönlü düzeltme gerekir. Kayıp kayıtlarını silmeyin.
