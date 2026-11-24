# Adım 15 — Depo çekirdeği: stok kartı, mal kabul / GKK, tahsis, çıkış fişi
25 Kasım 2026 • Durum: **uygulandı** (kod + Neon test branch'inde entegrasyon testi); canlı Neon'a migration `20261125000100-stock-core` gönderimle uygulanır.

Kaynak: firma mimari belgesi (ADMASOL ERP/MES Ana Mimari v1.2) Bölüm 07 "Hammadde, stok ve lot yönetimi" ve Bölüm 08 "Depo hareketleri ve malzeme tahsisi".
Belgedeki iki açık karar kullanıcıyla kapatıldı (K-079 birim, K-081 düşme zamanı).

## Kararlar
- **K-079** Stok kartı; birim adet, boyut kartta (dönüşüm yok).
- **K-080** Mal kabul lotu karantinada, GKK no ile; sertifikasız serbest bırakma yok; lot / heat no firmanın.
- **K-081** Tahsis → çıkış fişiyle düşme; tahsisli iş emrinde ilk talaşlı adım çıkış fişi ister.
- **K-082** Salt ekleme hareket defteri; negatif stok ve tahsisli adedin altına düşme yok.

## Akış
1. **Stok kartı** (`stock.items.manage`): kod, ad, tür, malzeme cinsi, boyut, kritik stok.
2. **Mal kabul** (`stock.lots.receive`): malzeme, firmanın lot no'su, heat no, sertifika no, tedarikçi, irsaliye, adet, raf. GKK no verilir; lot karantinada.
3. **GKK kararı** (`stock.lots.decide-quality`, kalite personeline bağlı hesap): serbest (sertifika no şart) veya ret (gerekçe).
4. **Tahsis** (`stock.reservations.reserve`): serbest lottan iş emrine, kullanılabilir adet kadar (iş emri satırı kilitli; eşzamanlı tahsis aşamaz).
5. **Çıkış fişi** (`stock.issues.issue`): tahsisin kalanından, parça parça; stok düşer. Tahsis tamamen verilince ilk talaşlı adım başlatılabilir.
6. **İade / düzeltme**: çıkıştan artan malzeme aynı lota geri girer; sayım farkı gerekçeli düzeltme hareketiyle.

## Minimum kabul testleri (belge) → entegrasyon testi `stock.test.js`
Karantinada rezerv yok • aynı kabul tekrarında çift hareket yok • hareket toplamı bakiyeyle uyuşur • lot iş emrine kadar izlenir • negatif stok yok •
düzeltme audit'te görünür • üretime çıkış tek transaction • tahsisli iş emrinde ilk adım çıkış fişi olmadan başlamaz.

## Ek (25 Kasım)
- **K-083 Raflar:** raf kodu, ad, kapasite (adet); doluluk çubuklu tablo; mal kabulde raf seçimi.
- **K-084 Ölçüm aletleri:** cihaz kartı + kalibrasyon geçmişi (salt ekleme), 7 gün kala uyarı; Depo → Ölçüm aletleri sekmesi.
- **K-085 Çıkış istekleri:** planlama → depo kuyruğu (ihtiyaç tarihi, gecikme, "satın alma gerekli"); tahsis isteğe bağlanır, çıkış tamamlanınca istek kapanır.
- **K-086 Takım listesi:** föyde kesici takım / tutucu (stok kartından), FRM-10 ve tablette görünür.
- **K-087 Satın alma talebi:** eksik malzeme otomatik / aktarımla talebe; Satın alma → Satın alma talepleri (siparişe çevir, iptal); mal kabul talebe bağlanır.
- **Ana Sayfa uyarıları:** kritik stok, kalibrasyon (7 gün kala / geçmiş), dönüşü geciken dış proses gönderimi.

## Henüz yok
Dış proses köprüsü (K-078: GKK kabulü → yarı mamul depo → sonraki adım), depo / raf tanımı, transfer, sayım fişi,
kesici takım ömrü / zimmet, sertifika dosyası (Q08), maliyet.
