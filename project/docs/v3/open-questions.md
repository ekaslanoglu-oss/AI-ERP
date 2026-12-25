## 18 Ekipten alınacak net kararlar

| Kod | Soru | Önerilen başlangıç | Karar sahibi / son tarih koşulu |
|---|---|---|---|
| Q01 | 18 Ocak V1 canlı üretim mi, takip pilotu mu? | Kontrollü uçtan uca dar V1 | Proje sorumlusu + müşteri; kodlama kapsamından önce |
| Q02 | Malzeme ne zaman rezerve/tüketilir? | Release rezerv; açık malzeme çıkışı, gerekiyorsa ilk op başlangıcıyla | Üretim + depo; stok/iş emri tasarımından önce |
| Q03 | Eksik stokla taslak iş emri açılabilir mi? | Evet; üretime açma guard’lı | Planlama + depo |
| Q04 | Kısmi üretim, fason ve sevkiyat gerekiyor mu? | İlk PRD’de var; korunması önerilir | Üretim + satış + kalite |
| Q05 | FAI, sapma kabulü ve imza ayrımı nasıl? | Ayrı hazırlayan/onaylayan; tip bazlı kapı | Kalite + müşteri şartları. **FAI kısmı karara bağlandı (K-107, 13 Aralık 2026):** ilk ürün işaretli iş emrinde Form 1/2/3; hazırlayan = onaylayan olabilir; onaysız FAI sevkiyatı durdurur. Sapma kabulü UYG raporunda (Adım 11) |
| Q06 | KG/MM/ADET ve maliyet yöntemi ne? | Eski 18,4 hassasiyet ve ağırlıklı ortalama başlangıç adayı | Depo + mali müşavir |
| Q07 | Tezgâh protokolü ve okunabilir alanlar? | Önce tek cihaz PoC | Yetkili servis + BT |
| Q08 | Teknik resimler ve yedekler nerede barınabilir? | Onaylı private depolama; testte sentetik veri **Karar (25 Aralık 2026): dosyalar yerel sunucuda.** Sunucu proje bitince kurulacak, programın tamamı oraya taşınacak; yedekleme o zaman planlanır. | Müşteri/yönetim/BT; gerçek veri yüklemeden önce |
| Q09 | 15 dk RPO dosyaları da kapsıyor mu? | Evetse dosya yedeği de sıklaştırılmalı | BT + yönetim |
| Q10 | Muhasebe geçiş tarihi, veri ve sağlayıcı? | Ayrı faz, paralel mutabakat | Mali müşavir + yönetim |
| Q11 | E-posta sağlayıcısı ve gönderim yetkileri? | Ayrı kurumsal posta kutusu; kontrollü eşleme Gelen e-postalar şimdilik programda gösterilmez; kullanıcı emin değil, karar açık (25 Aralık 2026). | BT + satın alma |
| Q12 | Saklama, imha, standart ve müşteri form sürümleri? | Yazılı politika ve belge şablonu onayı | Kalite + hukuk |
| Q13 | Rol matrisi ve ortak tablet oturumu? | İzin bazlı, fiyat ayrı, tablet kısa oturum | Bölüm sorumluları |
| Q14 | Tedarikçinin proses onay kaydı (K-113; ör. NADCAP kaplama) yoksa veya süresi geçmişse dış proses gönderimi ve o adıma bağlı satın alma siparişinin onayı engellensin mi? | Şimdilik yalnız uyarı (tedarikçi kartında); gönderim genel onaya (K-075) bakar. Engellenecekse `external` gönderimde ve sipariş onayında tek denetim eklenir | Kalite + satın alma |
| Q15 | İş emri adımı **atla** (başlamamış adımı gerekçeyle geçme) ve **aktar** (bir adımdaki sağlam adedi aynı parçanın başka iş emrine taşıma) gerekli mi? (PDF Bölüm 4, `production/operations` transfer / skip) | Uç 501; plan düzenleme (başlamamış adımı silme) ve eksik kapatma kullanılır **Karar (25 Aralık 2026): atlama önceden onayla: atölye ister, proje yöneticisi kendi hesabından onaylar (K-136). Aktarma: artan sağlam parça bitmiş ürün olarak depoya girer, başka iş emri oradan kalite onayıyla çeker.** | Üretim Kapandı: aktarma K-132, atlama K-136. |

Bu soruların hepsi bitmeden hiçbir kod yazılamaz anlamına gelmez. Altyapı ve sentetik verili temel akış ilerleyebilir; belirsiz iş kuralına bağlı tablo/ekran davranışı nihai ilan edilmez.

