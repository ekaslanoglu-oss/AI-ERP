# Adım 16 — Dış proses dönüşü → yarı mamul depo → sonraki adım (K-078, K-088)
27 Kasım 2026 • Durum: **uygulandı** (kod + Neon test branch'inde entegrasyon testi); canlı Neon'a migration `20261127000100-semi-finished-stock` gönderimle uygulanır.

Adım 14'te ertelenen K-078 köprüsü. Kullanıcı kararı (27 Kasım 2026): GKK'dan sonra ayrı depo girişi ve ayrı "üretime ver" adımı; dış proses ve fason için aynı kural.

## Akış
1. **GKK kararı** (Üretim → Dış proses, değişmedi): kabul + ret = gelen adet; ret UYG açar.
2. **Depo girişi** (Depo → Yarı mamul → "Depoya al", `stock.lots.receive`): GKK kaydının kabul adedinin tamamı seçilen rafa alınır; tarih dönüşten önce olamaz.
   Raf doluluğuna sayılır. Henüz sonraki adıma geçmez.
3. **Üretime ver** ("Üretime ver", `stock.issues.issue`): raftaki kalandan parça parça; adet, tarih, teslim alan. Verilen adet dış proses adımından sonraki
   miktarlı adımın kullanılabilir adedi olur. Sonraki adım yoksa (iş emrinin son adımı) sevk edilebilir adede eklenir.
4. **Sonraki adım**: kullanılabilir adet yokken depoda parça varsa tablet `STOCK_ISSUE_PENDING` der. Depoda parça varken adım kapanmaz (eksik kapatma da yok);
   son adım dış prosesse iş emri depodan verilmeden tamamlanmaz.

Dış prosesler planda son kontrolden önce yer alır (K-070); kullanıcının tarif ettiği devam (kalite / CMM → denetim → paketleme → sevkiyat → fatura) bu
sıradan gelir. Paketleme ve fatura henüz yok.

## Kurallar
- Kilit sırası önce iş emri, sonra yarı mamul lotu; aynı sürümle eşzamanlı iki çıkıştan biri `VERSION_CONFLICT`.
- Her komut Idempotency-Key, tek transaction ve audit'lidir (`stock.semi-finished.stored`, `stock.semi-finished.issued`); çıkış kaydı salt eklemedir.
- Migration öncesi GKK kabulleri `legacy` (tamamı verilmiş) yazıldı: canlıdaki akış değişmez, depoda görünmez.
- Yeni izin yok.

## Tablolar
`stock.wip_lots` (GKK kaydı başına tek lot: adet, verilen, raf, giriş tarihi), `stock.wip_issues` (salt ekleme).

## Testler
Birim: `computeFlow` depoda bekleyen / verilen adet. Entegrasyon (`external.test.js`): B05 akışı depo üzerinden (35 kabul → 0 kullanılabilir → rafa al →
20 + 15 ver → 35), yetki, tekrar istek, eşzamanlı çıkış, tarih kuralları, depoda parça varken son kontrol kapanmaz, hepsi verilince iş emri tamamlanır.

## Henüz yok
Eksik dönüş / kayıp kapatma, yarı mamulün raflar arası transferi, yarı mamul sayım düzeltmesi, paketleme, fatura.
