# Adım 20 — DÖF (CAPA, K-094)
28 Kasım 2026 • Durum: **uygulandı** (kod + Neon test branch'inde entegrasyon testi); canlı Neon'a migration `20261128000300-corrective-actions`
gönderimle uygulanır.

Kullanıcı kararları (27–28 Kasım 2026): DÖF yalnız UYG raporundan açılır; kapatma izni olan herkes kapatabilir (açan dahil); etkinlik hemen
karar (bekleme tarihi yok), "etkin değil" D4'e döner; kanıt şimdilik **dosyasız** (metin + belge yeri). Kararlar geçicidir ("sonradan değişiklik
yapılacak"): yöntem, adım listesi ve kaynak türü kodda tek yerde tanımlı, genişletilebilir.

## Akış
1. **Uygunsuzluklar** → rapor → **DÖF aç**: konu (rapor tanımı önerilir), sorumlu (etkin kullanıcı), termin (isteğe bağlı). Numara `DÖF-YYYY-NNNN`.
   Raporda iptal edilmemiş tek DÖF olur; rapor ve liste DÖF numarasını gösterir.
2. **Kalite → DÖF (CAPA)**: liste (açık / kapanan / iptal / tümü, "bana atananlar", arama; termini geçen kırmızı, ilerleme x/8).
3. **8D adımları**: D1 Ekip, D2 Problemin tanımı (rapor tanımıyla başlar), D3 Geçici önlem, D4 Kök neden, D5 Kalıcı düzeltici faaliyet,
   D6 Uygulama ve doğrulama, D7 Tekrarın önlenmesi, D8 Kapanış ve ekibin takdiri. Her adım içerik + "tamamlandı"; tamamlanan adımın içeriği olmalı.
4. **Kanıt**: adıma bağlı veya genel metin notu + belge no/yeri. Yalnız eklenir, değiştirilemez. Dosya yüklenmez.
5. **Etkinlik kararı** (D1–D7 tamamken): "Etkin" → D1–D7 kilitlenir; "Etkin değil" → D4–D8 yeniden açılır (yazılanlar kalır), karar geçmişte durur.
6. **Kapanış**: etkin kararı + D8 tamam. **İptal**: gerekçeyle (yanlış açılmış DÖF); rapora yeniden DÖF açılabilir.
7. **8D raporu**: yazdır / PDF (tarayıcı).

## Yetki
| İzin | İş |
|---|---|
| `quality.corrective-actions.read` | Liste, ayrıntı, rapor, sorumlu seçenekleri |
| `quality.corrective-actions.create` | UYG raporundan DÖF açma |
| `quality.corrective-actions.assign` | Konu, sorumlu, termin |
| `quality.corrective-actions.update` | Adım doldurma, kanıt ekleme |
| `quality.corrective-actions.verify-effectiveness` | Etkinlik kararı |
| `quality.corrective-actions.close` | Kapatma ve iptal |

Migration izinleri yalnız `system_admin` rolüne verir; diğer rollere Yönetim → Roller'den atanır.

## Veri
- `quality.corrective_actions`: başlık, durum (`open`/`closed`/`cancelled`), son etkinlik kararı; kapanış yalnız etkin kararla (DB kısıtı).
  Kısmi tekil indeks: raporda iptal edilmemiş tek DÖF (eşzamanlı açılışta kaybeden 409 `CAPA_EXISTS`).
- `quality.corrective_action_steps`: adım kopyası (kod, başlık, sıra, içerik, tamamlanma).
- `quality.capa_evidence`, `quality.corrective_action_reviews`: yalnız eklenir (UPDATE/DELETE tetikleyiciyle reddedilir).
- Her komut Idempotency-Key + sürüm kilidi (`version`) + audit, tek transaction.

## PDF balonlama düzeltmesi
"Ölçüleri bul" düğmesi gözden kaçıyordu. Artık PDF açılınca, listede resme yerleştirilmiş balon yoksa ölçüler bütün sayfalarda **otomatik** bulunup
balonlanır; düğme ana renkte "Ölçüleri otomatik bul". Elle balon ekleme, taşıma, silme aynen sürer.

## Testler
- Birim: `tests/unit/corrective-actions.test.js` (gövde doğrulama, 8D tanımı, süzgeç).
- Entegrasyon: `tests/integration/corrective-actions.test.js`: açma/tekrar istek/rapor başına tek DÖF, eşzamanlı açma, adımlar, kanıt, etkin değil → D4,
  etkin → kilit, kapanış koşulları, iptal ve yeniden açma, DB korumaları, yetki (salt okuma, yetkisiz, oturumsuz), audit.

## Açık
- Kanıt dosyası: kendi sunucuya geçince (depolama sürücüsü) eklenecek.
- Diğer kaynaklar (müşteri şikâyeti, iç denetim, tedarikçi) ve diğer yöntemler (ör. kısa DÖF): istenirse `CAPA_SOURCES` / `CAPA_METHODS`'a eklenir.
