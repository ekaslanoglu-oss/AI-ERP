# Adım 04 — İmzalı Netlify proxy ve istemci IP'si
31 Ekim 2026

## Sorun
- `TRUST_PROXY_HOPS=0` iken backend bütün kullanıcıları aynı adresten (`::1`) görüyordu; IP başına giriş sınırı (15 dk'da 50) herkes için ortaktı. 50 hatalı deneme tüm girişleri kilitleyebiliyordu.
- Render adresine Netlify'ı atlayarak doğrudan erişilebiliyor; sahte `X-Forwarded-For` ile IP sınırı atlatılabilirdi.

## Ölçüm (geçici uç, kaldırıldı)
Netlify → Render zinciri: `::1` (Render yerel proxy) ← `10.28.x` (Render iç LB) ← `104.23.x` (Cloudflare) ← `63.178.x` (Netlify çıkış) ← `100.64.x` (Netlify iç) ← istemci. İstemci 5. adımda; `x-nf-client-connection-ip` aynı değeri taşıyor. Render'a `TRUST_PROXY_HOPS=5` girildi (geçiş değeri).

## Çözüm
- `project/frontend/netlify.toml`: `/api/*` proxy kuralı `signed = "API_PROXY_SIGNING_SECRET"`. `public/_redirects` silindi (imza yalnız netlify.toml ile).
- `src/core/proxy-signature.js`: `x-nf-sign` (HS256) doğrulaması — yalnız HS256, sabit süreli karşılaştırma, `iss=netlify`, `exp` (30 sn tolerans), `site_url` ∈ `CLIENT_URL`. Sağlık uçları dışındaki `/api` istekleri imzasızsa 403 `PROXY_SIGNATURE_REQUIRED`; ret nedeni loga yalnız kod olarak yazılır.
- İmzalı istekte istemci IP'si `x-nf-client-connection-ip`'den okunur (proxy sayısı değişse de doğru). Giriş sınırında IPv6 /64 bloğa göre gruplanır.
- `PROXY_SIGNING_SECRET` production'da zorunlu (≥32 karakter); yerel/test ortamında boşsa imza istenmez.

## Ortam değişkenleri
| Yer | Ad | Değer |
|---|---|---|
| Netlify | `API_PROXY_SIGNING_SECRET` | Rastgele 64 hex; scope Runtime içermeli |
| Render | `PROXY_SIGNING_SECRET` | Netlify ile aynı değer |
| Yerel `backend/.env` (NODE_ENV=production ise) | `PROXY_SIGNING_SECRET` | Aynı değer; yoksa `admin:create` gibi komutlar başlamaz |

Sıra: önce iki panel, sonra push. Panel değişkenleri tek başına bir şeyi bozmaz.

## Sınırlar
- Netlify belgeleri HMAC anahtarının türetimini yazmıyor; değer doğrudan anahtar olarak kullanıldı. Canlıda 403 görülürse Render loglarındaki `reason` alanı (`signature`, `site`, `expired`…) nedeni gösterir.
- Geri dönüş: bu commit `git revert` ile geri alınır ve push edilir. Netlify/Render değişkenleri eski kodla zararsızdır, kalabilir.
