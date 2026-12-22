# Adım 38 — Risk ve fırsat kaydı (K-124)
22 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261222000200-risks` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Puan = olasılık 1–5 × etki 1–5 (1–25); 15 ve üstü yüksek, 8–14 orta, altı düşük (1a).
- Önlemler ayrı satır: sorumlu personel + son tarih + tamamlandı / açık, süresi geçince uyarı; önlemden DÖF açılabilir (2a).
- Önlem sonrası puan da tutulur (3a).
- Her kayıtta gözden geçirme günü; geçince uyarı. Aralık seviyeye göre: yüksek 3, orta 6, düşük 12 ay (4a).
- Kaynak listesi: tedarikçi, tezgâh / ekipman, personel, müşteri, kalite, iş sağlığı ve güvenliği, finans, diğer (5).

## Kurallar
- Tür: risk / fırsat. Fırsat da aynı puanla değerlendirilir; özetlerde ayrı sayılır.
- Geçerli puan: önlem sonrası puan varsa o, yoksa ilk puan. Seviye ve gözden geçirme aralığı geçerli puandan.
- Yeni kayıtta ilk gözden geçirme günü = bugün + aralık. Gözden geçirme (gün bugünden ileri olamaz, `REVIEWED_IN_FUTURE`): puanlar ve değerlendirme notu; değiştirilemez geçmişe (`quality.risk_reviews`, tetikleyici) yazılır; sonraki gün = gözden geçirme günü + yeni seviyenin aralığı.
- Bilgi düzeltme (tür, kaynak, başlık, açıklama, sorumlu) puanı değiştirmez; puan yalnız gözden geçirmeyle değişir.
- Sorumlu (kayıt ve önlem) etkin personel (`RISK_OWNER_NOT_ACTIVE`, `ACTION_OWNER_NOT_ACTIVE`); pasife alınmış ama kayıtlı kişi kalabilir.
- Önlem: açıklama, sorumlu, son tarih; kayda en çok 100. Açık ve DÖF'süz önlem düzeltilir / notla tamamlanır (`ACTION_DONE`, `ACTION_HAS_CAPA`). Gecikmiş = açık ve son tarih geçmiş.
- Önlemden DÖF (`risk_action_id`, DÖF kaynağı 'risk'): önlem açık, kayıt etkin olmalı; önleme iptal edilmemiş tek DÖF (`CAPA_EXISTS`). DÖF kapanınca önlem "DÖF … kapandı." notuyla tamamlanır, kaydın sürümü artar.
- Kapanış (risk ortadan kalktı / fırsat değerlendirildi): gerekçe zorunlu, bütün önlemler tamamlanmış olmalı (`ACTIONS_OPEN`); kapanan kayıt değişmez (`RISK_CLOSED`). Varsayım: kapanan kayıt yeniden açılmaz; gerekirse yeni kayıt açılır.
- YGG rakamlarına (başlık "Risk ve fırsatlar") etkin kayıt özeti eklendi (seviyeler, fırsat, geciken gözden geçirme, açık / gecikmiş önlem); "yapıldı"da dondurulur.
- İzinler: `quality.risks.read`, `quality.risks.manage` (ekle, düzelt, gözden geçir, önlem), `quality.risks.close`.
- Komut yanıtı kısa (`{item:{id,number,status,version,review_due}}`); ekran ayrıntıyı yeniden okur.

## Testler
`tests/integration/risks.test.js`: migration (tablolar, izinler, foundation, DÖF kaynak kısıtı), ekleme (hatalı puan, eksik önlem sonrası puan, pasif sorumlu, tekrar istek, kısa yanıt, seviyeye göre ilk gözden geçirme günü, sıralama ve süzgeçler, yetki), düzeltme (puan alanı reddi, sürüm çakışması), gözden geçirme (ileri tarih, puan ve sonraki gün, değiştirilemez geçmiş, gecikme uyarısı), önlemler (pasif sorumlu, eşzamanlı giriş, düzeltme, gecikmiş, notla tamamlama, kapanış engeli, yetki), önlemden DÖF (eşzamanlı tek DÖF, DÖF kapanınca önlem tamamlanır), YGG risk özeti, kapanış ve audit izi. Birim: `risks` (seviye, aralık, girdi, süzgeç, DÖF kaynağı). `quality-audits` ve `management-reviews` son 501 denetimi `/quality/scrap`'e alındı.
