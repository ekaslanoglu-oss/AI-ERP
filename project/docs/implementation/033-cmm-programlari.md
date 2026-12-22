# Adım 33 — CMM programları (K-119)
19 Aralık 2026 • Durum: **uygulandı** (dosya yükleme hariç). Canlı Neon'a migration `20261219000200-cmm-programs` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Kayıt + dosyanın yeri; **dosya yükleme de istendi** ama nerede saklanacağı iş yeriyle konuşulacak (Q08). Şimdilik yalnız yer yazılır.
- **Onay yok**: kaydedilen program hemen geçerli.
- Takip tablosunda program var / yok; **program yoksa CMM ölçüm adımı başlatılamaz**.
- CMM adımı: işlem türü adında "CMM" geçen kontrol adımı (takip tablosuyla aynı kural).

## Kurallar
- Program parça revizyonuna bağlı (`part_revision_id`, parça etkin olmalı). Ad + revizyon revizyonda tekil (`PROGRAM_REVISION_EXISTS`, büyük/küçük harf farkı sayılmaz).
- Aynı adla tek geçerli program: yeni revizyon kaydedilince eskisi `obsolete` olur, `superseded_by_id` yenisini gösterir ("Yeni revizyon X kaydedildi.").
- Düzeltme: yazılım, yer, yazan, not (ad ve revizyon değişmez). Geçersiz yapma gerekçeli. Geçersiz program değişmez (`PROGRAM_OBSOLETE`).
- Atölye başlatma: `op.category='inspection'` ve tür adı `/cmm/i` ise iş emrinin `part_revision_id`'sinde geçerli program aranır, yoksa 409 `CMM_PROGRAM_MISSING`. Program satırı başlatma sırasında paylaşımlı kilitlenir.
- Takip tablosu `cmm_programming`: geçerli program varsa `done` + "ad rev. X"; yoksa ve iş emrinde CMM adımı varsa `missing`; ikisi de yoksa `null`.
- İzinler: `quality.cmm-programs.read`, `quality.cmm-programs.manage` (seçenekler ucu da manage ister).

## Testler
`tests/integration/cmm-programs.test.js`: migration, kurulum (CMM adımlı iş emri), programsız başlatma engeli, kayıt doğrulaması ve tekrar istek, yeni revizyonla eskisinin geçersiz olması, aynı revizyon reddi, programla başlatma, takip tablosu, düzeltme / sürüm çakışması, geçersiz yapma, audit sırası. Birim: `cmm-programs`, `tracking`.

## Açık
- Dosya yükleme (Q08 kararı sonrası).
