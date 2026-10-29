## 16 Test ve kabul senaryoları

Testler dosya sayısı veya yalnız yüzde kapsam için değil, sistemin yanlış üretim/finans sonucu vermesini önlemek için seçilmiştir. Birim test + gerçek PostgreSQL entegrasyonu + uçtan uca kullanıcı kabulü gerekir. SQL/transaction testlerini SQLite ile ikame etmeyelim.

| No | Senaryo | Başarı ölçütü |
|---|---|---|
| AT01 | İki kullanıcı aynı son stoğu rezerve eder | Biri başarılı, diğeri kontrollü yetersiz stok; negatif kullanılabilir yok |
| AT02 | İş emri oluşturma/serbest bırakmada son adım hata verir | İş, rezerv, audit ve outbox yarım kalmaz |
| AT03 | Aynı üretim POST’u tekrar gelir | Tek üretim ve stok etkisi; aynı yanıt/kimlik |
| AT04 | Eski version ile kayıt güncellenir | 409; diğer kullanıcının değişikliği ezilmez |
| AT05 | FAI beklerken seri üretim bildirimi | Sunucuda reddedilir; yalnız UI engeli değil |
| AT06 | 100 parçadan 40 aktarılır | Sonraki operasyon 40’ı aşamaz; kalan 60 takip edilir |
| AT07 | Tolerans dışı ölçüm | Değer kanıtı saklanır, yetkisiz kabul ve sevk engellenir |
| AT08 | Süresi geçmiş kalibrasyon | Yeni ölçüm için uygunluk kontrolü; eski kayıt geçerliliği olay tarihine göre korunur |
| AT09 | NCR 10 parçayı etkiler | Yalnız uygun kapsam bloke; yanlışlıkla bütün/hiç blokaj oluşmaz |
| AT10 | Fason kısmi dönüş ve kısmi kabul | Gönderilen/dönen/kabul/ret/bekleyen miktarlar dengeli |
| AT11 | 40 + 60 kısmi sevkiyat | Sipariş ve mamul stok doğru; fazla sevk yok |
| AT12 | Revizyon B yayınlanır, eski iş A ile sürer | Rota/ölçüm/dosya snapshot’ı değişmez |
| AT13 | Outbox worker commit sonrası kapanır | Yeniden çalışınca çift stok/fiş olmadan tamamlanır |
| AT14 | Redis kaybolur, DB sağlam | Kalıcı iş niyetlerinden kuyruk yeniden kurulur |
| AT15 | E-posta gönderildi, sonuç kaydı yazılamadı | Belirsiz durum görünür; kör tekrar/çift iş gizlenmez |
| AT16 | İki worker aynı aggregate olaylarını işler | Sıra/versiyon guard’ları durumun geriye gitmesini önler |
| AT17 | Edge kesinti, restart, gap, tekrar batch | Kalıcı alınmamış veri silinmez; tekrar tekilleşir |
| AT18 | Eski STATE ve sayaç reseti | Güncel durum geriye gitmez; negatif/çift üretim yok |
| AT19 | Yanlış tedarikçiden aynı konu etiketi | Otomatik yanlış eşleme yok; inceleme kuyruğu |
| AT20 | Fiyat yetkisi olmayan kullanıcı | API, export, WS ve dosyada fiyat/maliyet yok |
| AT21 | Rol iptali, pasif kullanıcı ve refresh reuse | Sonraki yetkili işlemler engellenir; socket/session kapanır |
| AT22 | Offline operatör değişimi ve çakışma | Eski komut yeni operatöre yazılmaz; çatışma kaybolmaz |
| AT23 | Aynı muhasebe kaynağı tekrar işlenir | Bir fiş; denge doğru; kapanmış döneme yazılamaz |
| AT24 | DB ve dosya yedeğinden geri dönüş | İlişkiler/hash’ler doğru; hedef kayıp ve süre ölçülür |
| AT25 | Veri taşıma sonrası açılış ve bakiyeler | Eski sistemle kontrol toplamları ve örnek belgeler eşleşir |
| AT26 | Gerçekçi ingest ve 50 eşzamanlı kullanıcı | Belirlenen yanıt/lag hedefleri ölçülür; cihaz tamponu sınırsız büyümez |

Kritik iş akışı her fazda gerçek kullanıcı tarafından denenmeli. Formun kaydolması, arka plan maliyetinin ve diğer modül etkilerinin doğru olduğu anlamına gelmez. Kullanıcının önceki ilkesi korunur: bir özellik bütün sistemde doğru davrandığında tamamlanır.

