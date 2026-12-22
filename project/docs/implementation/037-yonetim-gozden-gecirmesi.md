# Adım 37 — Yönetim gözden geçirmesi (K-123)
22 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261222000100-management-reviews` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Rakamları sistem doldurur, toplantıda başlıklara yorum yazılır (1a).
- Kararlar ayrı satır: sorumlu + son tarih + tamamlandı / açık, süresi geçince uyarı (2a); istenirse karardan DÖF açılır (2c).
- Akış planlandı → yapıldı → kapandı, iç denetim gibi (3a).
- Katılımcılar personelden seçilir.

## Kurallar
- Dönem: başlangıç ≤ bitiş, en çok 3 yıl (`INVALID_PERIOD`, `PERIOD_TOO_LONG`). Katılımcı 1–50 etkin personel (`PARTICIPANTS_REQUIRED`, `PARTICIPANT_NOT_ACTIVE`); pasife alınmış ama kayıtlı katılımcı kalabilir.
- Plan (dönem, tarih, gündem, katılımcılar) yalnız planlıyken değişir; planlıyken gerekçeli iptal (`REVIEW_NOT_PLANNED`).
- Rakamlar (`computeFigures`, İstanbul günü): UYG (tespit günü; adet, kaynak, karar, şu an açık), DÖF (dönemde açılan / kapanan, şu an açık / gecikmiş), denetimler (yapıldığı gün; tür, bulgu türü, şu an açık bulgu), teslim (sevk günü; termin = kalem, yoksa sipariş; termini olmayan oran dışında), müşteri muayenesi (denetim günü), iadeler (kayıt günü, iptal hariç), tedarikçi değerlendirmesi (dönem yıllarında tamamlanan), önceki YGG kararları (bu YGG hariç; açık olanlardan en çok 50).
- Planlıyken rakamlar her okumada hesaplanır; "yapıldı" kaydında `figures`'a dondurulur (gün bugünden ileri olamaz, `HELD_IN_FUTURE`; katılanlar verilirse yenilenir).
- Yorumlar: 13 başlık (AS9100 9.3.2), her biri en çok 4000 karakter; planlı ve yapıldı durumunda yazılır, gönderilen nesne öncekinin yerine geçer (`REVIEW_NOT_OPEN`).
- Kararlar yalnız yapılmış YGG'ye: tür (iyileştirme, değişiklik, kaynak, diğer), açıklama, sorumlu etkin personel (`ACTION_OWNER_NOT_ACTIVE`), son tarih; en çok 200. Açık ve DÖF'süz karar düzeltilir / notla tamamlanır (`ACTION_DONE`, `ACTION_HAS_CAPA`). Gecikmiş = açık ve son tarih geçmiş.
- Karardan DÖF (`management_review_action_id`): karar açık, YGG yapılmış olmalı; karara iptal edilmemiş tek DÖF (eşzamanlıda kısmi tekil indeks, `CAPA_EXISTS`). DÖF kapanınca karar "DÖF … kapandı." notuyla tamamlanır, YGG sürümü artar.
- Kapanış: bütün kararlar tamamlanmış olmalı (`ACTIONS_OPEN`). Varsayım (iç denetimle aynı); uzun vadeli kararlar için YGG "yapıldı"da bekler, sonraki YGG'de "önceki kararlar" olarak görünür.
- Komut yanıtı kısa (`{item:{id,number,status,version}}`); ekran ayrıntıyı yeniden okur.

## Testler
`tests/integration/management-reviews.test.js`: migration (tablolar, izinler, foundation, DÖF kaynak kısıtı), plan (hatalı girdi, pasif katılımcı, tekrar istek, kısa yanıt, düzeltme, sürüm çakışması, iptal, yetki), canlı rakamlar, yorumlar, yapıldı (dondurma, ileri tarih, kilit), kararlar (pasif sorumlu, eşzamanlı giriş, düzeltme, gecikmiş uyarısı, notla tamamlama, kapanış engeli), önceki kararlar sonraki YGG'de, karardan DÖF (eşzamanlı tek DÖF, DÖF kapanınca karar tamamlanır), kapanış ve audit izi. Birim: `management-reviews` (girdi, süzgeç, teslim oranı, DÖF kaynağı).
