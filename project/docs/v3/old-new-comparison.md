## 3 Eski proje ile yeni proje arasındaki farklar

| Alan | İlk gereksinim veya eski iskelet | Yeni belge | Değerlendirme ve etkisi |
|---|---|---|---|
| Genel muhasebe | P38 s.1,18–20: genel muhasebe kapsam dışı; teklif, maliyet, fatura, ödeme | P25 s.14–16; M83 s.67–68: mevcut muhasebe yazılımının yerini alma | Büyük yeni kapsam; hesap planı, yevmiye, dönem kapanışı, e-belge ve veri devri gerekir |
| Tezgâh bağlantısı | P38 s.37: Faz 3; ilk aşamada manuel giriş | P25 s.21: Faz 2; M83 s.55–59: M80, Edge, SQLite, ingest | Otomasyon öne geliyor; gerçek cihaz denemesi ve fabrika ağı gerekiyor |
| Kalite | P38 s.14–16: FAI, ölçüm, NCR, kalibrasyon, CMM; 8D/CAPA ileride | P25 s.11–13; M83 s.64: geniş QMS, CAPA, denetim, risk, doküman ve tedarikçi onayı | Kalite tamamen yeni değil; yönetişim ve belge kapsamı büyüyor |
| Fason/e-posta | P38 s.17–18,32–33: sevk/dönüş, sertifika, bildirim, e-posta | M83 s.60–63: gelen e-posta eşleştirme ve ek işleme | Yeni olan çift yönlü entegrasyon; fason sürecinin kendisi eski kapsamda var |
| MVP kalite kapısı | P38 s.36: temel FAI, ölçüm ve NCR Faz 1 | P25 s.21: kalite Faz 2; M83 s.80: MVP çıktısı sevke kadar | İlk canlı sevkiyatın hangi kalite kontrolüyle yapılacağı netleşmeli |
| Planlama | P38 s.36: Gantt/kapasite Faz 2 | P25 s.21: çizelgeleme Faz 3 | İleri pano sonraya gider; temel operasyon sırası ve termin riski erken gerekli |
| Teklif/finans | P38 s.36: Faz 2 | M83 s.80: muhasebe/teklif Faz 3 | Fiyatlandırma erken isteniyorsa faz bağımlılığı yeniden kurulmalı |
| Görev/iç talep | İlk MVP’de ayrı güçlü başlık değil | P25 s.5,21; M83 s.6: temel görev/iç talep Faz 1 | Yeni netleşen ekran ve yaşam döngüleri |
| Tesviye/acil | İlk rota/öncelik mekanizması içinde karşılanabilir | M83 s.43: TESVIYE ve is_urgent açık tanımlı | Sıfırdan bağımsız modül gerekmez; manuel istasyon ve kuyruk kuralları ayrıntılanır |
| Dashboard | P38 s.6–7: üretim/termin ağırlıklı kartlar | P25 s.3–5; M83 s.65–66: ticari kartlar + iş takip tablosu + operasyon kartları | Sayı artışından çok öncelik değişiyor; yetkiye ve devredeki modüle göre görünürlük gerekir |
| Kimlik ve veri türleri | P38 s.24–28, ZIP: UUID; miktar 18,4 | M83 s.35: bigint identity; miktar 18,3 | API, migration ve hassasiyet kararı; otomatik ve sessiz dönüşüm yapılmamalı |
| Oturum | P38 s.28: 15 dk erişim, 12 saat yenileme | M83 s.30: 15 dk erişim, 7 gün yenileme, rotation | Ofis/tablet politikası ayrılmalı; ortak tablette 7 gün varsayılmamalı |
| Yedek hedefi | P38 s.34: RPO 1 saat, RTO 4 saat | P25 s.18; M83 s.79: RPO 15 dk, RTO 4 saat | DB kadar dosya deposu da hedefe uymalı |
| Ölçek | P38 s.34: 5 yılda yaklaşık 2 milyon üretim/ölçüm kaydı | P25 s.19; M83 s.79: yaklaşık 7 milyon ham olay/gün | Kayıt türleri aynı değil; yeni yüksek hacimli telemetri katmanı ekleniyor |
| Barındırma | ZIP: Netlify–Render–Neon | M83 s.75–79: nginx, API, worker, DB, Redis, dosyalar; tek Linux sunucu | Hedef dağıtım değişiyor. Şirket içi mi bulut mu sorusu açık |

### Eski gereksinimlerden kaybedilmemesi gerekenler

P38 s.7–20,22–28’deki aşağıdaki ayrıntılar yeni belgede aynı açıklıkta tekrarlanmıyor. Bunlar kaldırılmış kabul edilmeyecek: sipariş kalemi bazında termin, orijinal termin tarihi, kısmi sevkiyat, iş emri bölme, kısmi operasyon aktarımı, rota/kontrol planı snapshot’ı, hazırlık ve üretim süresinin ayrılması, vardiya devri, kg/mm/adet dönüşümü, kesim ve alın temizleme payı, takım iadesi/ömür takibi, ölçüm cihazı geçerliliği, kısmi fason dönüş, CMM sütun eşleştirmesi, ağırlıklı ortalama maliyet seçimi, yönetici TOTP, fiyat alanının API’den çıkarılması. Her biri gereksinim kataloğunda korunacak veya müşteri kararıyla gerekçeli biçimde değiştirilecek.

