# Adım 32 — İç ve dış denetimler (K-118)
19 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261219000100-quality-audits` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- İç denetim ve dış denetim (müşteri, belgelendirme kuruluşu) **aynı ekranda**, tür seçilerek.
- Aşamalar: **planlandı → yapıldı → kapandı**.
- Majör / minör bulgudan **tek tuşla DÖF**; gözlem / iyileştirme için DÖF zorunlu değil; DÖF kapanınca bulgu kapanır.
- Denetçi **personelden seçilir**; dışarıdan gelen denetçinin adı yazılır. Kişi kendi bölümünü denetliyorsa **uyarı** (engel yok).

## Kurallar
- Numara `DNT-YYYY-NNNN` (`core.number_counters` `quality.audit`). Dış denetimde kuruluş zorunlu (`ORGANIZATION_REQUIRED`); denetçi tam biri (`AUDITOR_REQUIRED`), personel etkin olmalı (`AUDITOR_NOT_ACTIVE`).
- Plan bilgisi ve iptal yalnız planlıyken (`AUDIT_NOT_PLANNED`). Yapıldı günü bugünden ileri olamaz (`PERFORMED_IN_FUTURE`).
- Bulgu yalnız yapılmış denetime (`AUDIT_NOT_PERFORMED`), en çok 200. Bulgu komutları denetimin `version`'ıyla kilitlenir.
- Bulgu düzeltme: açık ve DÖF'süz (`FINDING_CLOSED`, `FINDING_HAS_CAPA`). Notla kapatma yalnız gözlem / iyileştirme (`FINDING_NEEDS_CAPA`).
- DÖF: `POST /quality/corrective-actions` gövdesinde `nonconformance_id` ya da `audit_finding_id` (tam biri, `INVALID_SOURCE`); bulgu açık ve denetim yapılmış olmalı. Bulguya iptal edilmemiş tek DÖF (`CAPA_EXISTS`, kısmi tekil indeks). D2 bulgu açıklamasıyla başlar. DÖF kapanınca bulgu "DÖF … kapandı." notuyla kapanır, denetimin sürümü artar, audit kaydı `quality.audit.finding-closed`. İptal edilen DÖF bulguyu açık bırakır.
- Kapanış: açık bulgu yoksa (`FINDINGS_OPEN`).
- İzinler: `quality.audits.read`, `.create` (planla / düzelt / iptal), `.record-finding` (yapıldı, bulgular), `.close`. Bulgudan DÖF `quality.corrective-actions.create` ister.

## Testler
`tests/integration/quality-audits.test.js`: migration ve kaynak kısıtı, plan doğrulaması ve tekrar istek, bağımsızlık uyarısı, yetki, eşzamanlı bulgu girişi ve eşzamanlı DÖF açılışı, DÖF kapanınca bulgu kapanışı, DÖF iptali, kapanış. Birim: `quality-audits`, `corrective-actions`.
