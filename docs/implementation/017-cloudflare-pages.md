# 017 — Cloudflare Pages ile yayın (K-089)

`*.netlify.app` Türkiye'den açılmadığı ve Netlify kredisi yetmediği için frontend Cloudflare Pages'te de yayınlanabilir. Backend (Render) ve DB (Neon) değişmez.

## Kod
- `frontend/functions/api/[[path]].js`: Pages Function. `/api/*` isteğini `API_PROXY_TARGET`'a (Render) iletir; `API_PROXY_SIGNING_SECRET` ile 60 sn geçerli HS256 imza (`x-proxy-sign`; iss=cloudflare, site_url, ip) ekler. Tarayıcıdan gelen `x-nf-sign`, `x-proxy-sign`, IP başlıkları atılır. Ayar yoksa 503 `PROXY_NOT_CONFIGURED`.
- `backend/src/core/proxy-signature.js`: `x-nf-sign` varsa Netlify (iss=netlify), yoksa `x-proxy-sign` (iss=cloudflare) doğrulanır. Cloudflare'de istemci IP'si imzalı yükten alınır.
- `frontend/cloudflare/_headers`: CSP ve diğer güvenlik başlıkları (`netlify.toml` ile aynı tutulmalı). `npm run build:cloudflare` derleme sonrası `dist/_headers`'a kopyalar.

## Cloudflare Pages ayarları
- Proje: Workers & Pages → Create → Pages → Connect to Git → repo.
- Production branch: `main`. Framework preset: None. Build command: `npm run build:cloudflare`. Build output directory: `dist`. Root directory: `project/frontend`.
- Variables and Secrets (Production): `API_PROXY_TARGET` = Render kök adresi (https); `API_PROXY_SIGNING_SECRET` (Secret) = Render `PROXY_SIGNING_SECRET`; `NODE_VERSION` = `22`.
- Render `CLIENT_URL`: virgülle yeni adres(ler) eklenir (`https://proje.pages.dev`, `https://erp.firma.com`). Eklenmeyen adresten gelen istek 403 (imza site) / CORS hatası alır.

## Testler
`tests/unit/proxy-signature.test.js`: Cloudflare imzası kabul; başlık/yayıncı karıştırma, başka site ve imzasız istek reddi; Pages Function'ın gerçek backend'e GET ve POST (gövde, Idempotency-Key, çerez) iletmesi, sahte başlıkların atılması, ayar eksikliğinde 503.

## Cloudflare Workers (`*.workers.dev`, K-092)
`*.pages.dev` TT Güvenli İnternet'te engelli, `*.workers.dev` açılıyor. Aynı derleme Worker olarak da yayınlanır:
- `frontend/wrangler.jsonc`: `dist` statik varlık (SPA), `/api/*` önce Worker'a (`run_worker_first`). `API_PROXY_TARGET` burada **yazılmaz**: her geliştiricinin Worker'ı kendi Render'ına gider, değer Worker → Settings → Variables and Secrets'ta (Text) girilir; `keep_vars` yayında paneldeki değişkenleri korur. (7 Aralık 2026'ya kadar dosyada `admasol-erp.onrender.com` vardı; her yayın paneldeki değeri ezdi, Git'e bağlı ikinci Worker isteği başka backend'e iletti ve 403 `PROXY_SIGNATURE_REQUIRED` aldı.)
- `VITE_API_BASE_URL=/api/v1` `frontend/.env.production`'dan gelir (Git'te); panelde derleme değişkeni gerekmez.
- Git'e bağlı Worker (Workers Builds; ör. `ai-erp`, repo `ekaslanoglu-oss/AI-ERP`, dal `main`): Root directory `project/frontend`, Build command `npm run build:cloudflare`, Deploy command `npx wrangler deploy`. Worker adı dosyadakinden (`admasol-erp`) farklıysa CI kendi adını kullanır ve dosyadaki adı değiştiren bir PR açabilir: birleştirilmez (diğer Worker'ın adı bozulur).
- `frontend/cloudflare/worker.js`: `/api/*` → Pages Function'daki `onRequest` (aynı imza), diğerleri `env.ASSETS`. Güvenlik başlıkları yine `dist/_headers`'tan.
- Kurulum: Workers & Pages → Create → Workers → Import a repository → repo `yarenirem/admasol-erp`, dal `ortak-main`, Root directory `project/frontend`, Build command `npm run build:cloudflare`, Deploy command `npx wrangler deploy`. Build variable `NODE_VERSION=22`.
- İlk dağıtımdan sonra Worker → Settings → Variables and Secrets: `API_PROXY_SIGNING_SECRET` (Secret) = Render `PROXY_SIGNING_SECRET`. Adres `https://admasol-erp.<hesap>.workers.dev`; Render `CLIENT_URL`'e eklenir.
- 28 Kasım: panelden oluşturma 500 verdi; Worker `npx wrangler@4 deploy` ile yayınlandı (`https://admasol-erp.yarenirem-03.workers.dev`), secret `wrangler secret put`. Git'e bağlı değil: frontend değişince `npm run build:cloudflare && npx wrangler@4 deploy` (project/frontend).
- K-093: Render'ın Cloudflare'i proxy isteklerine ara ara JSON olmayan 429 verir; proxy bunu 3 kez tekrar dener (test: `proxy-signature.test.js`).
