# Talaşlı İmalat ERP

Talaşlı imalat (havacılık/AS9100) firması için ERP + MES. Yanıtları Türkçe ver.

@project/AGENTS.md

## Durum
Mimari v3 belgede hazır, uygulama başlangıçta. Gerçekten çalışan: auth (giriş/çıkış/oturum/izin), 7 kimlik tablosu, 2 migration, React giriş ve hesap ekranı. Diğer modüller, modeller (`*.model.js`), workflow'lar, `middleware/*` ve frontend `features/*` dosyalarının çoğu `PLANLANDI` / `TASARIM_ADAYI` taslağıdır ve `PlannedFeatureError` fırlatır. Bir dosyayı çalışıyor sanmadan önce içine bak. Güncel ilerleme: `project/docs/v3/implementation-status.md` ve `project/docs/implementation/`.

## Yapı
- `project/backend` — Express 4 + Sequelize 6 + PostgreSQL, ESM. Akış: routes → controller → service → repository. Örnek alınacak gerçek modül: `src/modules/auth/`.
- `project/frontend` — React 19 + Vite 7 + Tailwind 4.
- `project/edge-gateway`, `project/packages`, `project/infra` — taslak.
- `project/docs/v3` — hedef mimari. Önce `architecture.md`, `data-model.md`, `findings.md` (B01–B24 bulguları ve kabul kriterleri), `decisions.md`, `open-questions.md` (Q01–Q13).
- `project/docs/v3/catalogs/*.json` — tablo, endpoint, izin ve olay envanteri (plan, uygulama değil).
- Kök dizindeki `ekle.mjs`, `kontrol.mjs`, `MANIFEST.json`, `DOSYA-*` — mimari paketinin teslim araçları. `kontrol.mjs` dosyaları SHA-256 manifestine göre denetler; proje kodu değiştikçe başarısız olması beklenir, geliştirme testi olarak kullanma.

## Komutlar
Backend (`project/backend`):
- `npm test` — birim/HTTP testleri
- `npm run test:integration` — SQL testleri; ayrı `*_test` DB gerekir: `TEST_DATABASE_URL`, `NODE_ENV=test`, `ALLOW_TEST_DB_WRITES=1`. Asla üretim DB'sine karşı çalıştırma.
- `npm run models:check`
- `npm run db:migrate:status` / `npm run db:migrate` — hedef DB'yi değiştirir, çalıştırmadan önce sor.
- `npm run admin:create` — etkileşimli, terminalde kullanıcı çalıştırır.

Frontend (`project/frontend`): `npm run dev`, `npm run build`.

## Çalışma kuralları
- Yeni migration ekle; mevcut migration'ı değiştirme. Model ve migration aynı değişiklikte.
- Her yeni migration'da `project/backend/src/config/foundation.json` güncellenir: `migration` alanı en son migration dosyasının adı, `tables` listesi yeni tabloları içerir. Güncellenmezse `/api/v1/health/ready` eksik migration'ı fark etmez.
- Belirsiz iş kuralı `open-questions.md`'de açıksa uydurma; varsayımı açıkça söyle veya sor.
- Yeni özellik için `findings.md`'deki ilgili "Kabul" maddelerini test olarak yaz.
- Taslak dosyayı uygularken başındaki `PLANLANDI` yorumunu kaldır, `implementation-status.md`'yi güncelle.
- Windows PowerShell 5.1: dosyalar UTF-8; `Get-Content` kullanırken `-Encoding UTF8` ver.
- `.env`, gerçek müşteri verisi ve teknik resimler Git'e girmez.
