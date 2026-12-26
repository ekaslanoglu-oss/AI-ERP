# Adım 31 — Personel yetkinlikleri, duruş / hurda nedenleri (K-117)
18 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261218000600-skills-reasons` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Yetkinlik: kayıt + atölyede **yalnız uyarı** (işlem durmaz) + süre takibi.
- Tanımlar: **duruş + hurda nedenleri**.
- Saklama politikaları: **gerek yok** (501). Genel ayarlar 26 Aralık'ta eklendi (K-139, Adım 52).

## Kurallar
- `/users/skills` (`users.skills.read` / `users.skills.manage`): etkin personel + etkin tezgâh grubu; personel-grup başına tek etkin kayıt (`DUPLICATE_SKILL`); güncelleme seviye / geçerlilik / not; geri alma gerekçeli (`SKILL_REVOKED` sonrası değişmez).
  Durum İstanbul gününe göre: geçerli / süresi yaklaşıyor (30 gün) / süresi geçti / geri alındı; `state` süzgeci (varsayılan etkin).
- `GET /production/shop-floor/staff`: personel başına `skills` ve `scrap_reasons`. Tablet talaşlı adımda uyarı gösterir.
- `/settings/definitions/downtime-reasons`, `/settings/definitions/scrap-reasons` (`settings.definitions.read|update`): kod (büyük harf) + ad, pasife alma, kullanılmamışı silme.
- UYG kararı `reason_id` (etkin hurda nedeni, `INVALID_REASON_CODE`); arıza bildirimi `downtime_reason_id` (yalnız arızada).

## Testler
`tests/integration/shop-floor.test.js` → "Skills and reason lists (K-117)"; birim: `machine-maintenance`, `outbox`.
