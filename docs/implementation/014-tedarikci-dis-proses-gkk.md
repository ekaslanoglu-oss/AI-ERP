# Adım 14 — Tedarikçi kartı, dış proses gönderimi ve dönüş / GKK
24 Kasım 2026 • Durum: **uygulandı** (kod + Neon test branch'inde entegrasyon testi); canlı Neon'a migration `20261124000100-suppliers-external-dispatches` gönderimle uygulanır.

Yol haritasının 1. maddesi (tedarikçi kartı + dış proses takibi). B05 (fason dönüşünde kalite kapısı, P0) kapanır. Depo modülü ve köprüsü sonraki adımdır.

## Kararlar (24 Kasım 2026, kullanıcı)
- **K-075 Onaylı tedarikçi:** tedarikçi kartında onay durumu (onaylı / şartlı onaylı / onaysız) ve isteğe bağlı geçerlilik tarihi. Onaysız, süresi geçmiş veya
  pasif tedarikçiye dış proses gönderilemez. Onay durumu ayrı izinle (`purchasing.supplier-approvals.approve`) belirlenir; şartlı ve onaysız karar gerekçe ister.
- **K-076 Parça parça gönderim, dönüş tarihi elle:** aynı dış proses adımına parçalar birkaç parti hâlinde gidebilir. Dönüş süresi firmaya bağlıdır; firmanın o
  sefer verdiği beklenen dönüş tarihi her gönderimde elle girilir (kartta süre tutulmaz).
- **K-077 Dönüş GKK'ya gider:** dönen parça GKK numarasıyla karantinaya girer; GKK kabul ettiği adet adımın sağlamı olur ve yalnız o sonraki adıma geçer.
  Ret uygunsuzluk (UYG, kaynak "girdi kontrol") açar. Dönüşte tarih, adet, dönüş irsaliyesi ve tedarikçi sertifika no kaydedilir.
- **K-078 Depo köprüsü sonra:** GKK onayından sonra depo girişi istenir; depo modülü yazılınca "GKK kabulü → depo → sonraki adım" köprüsü kurulacak.
  O zamana kadar kabul edilen adet doğrudan sonraki adımda kullanılabilir.

## Akış
1. **Tedarikçi kartı** (Satın alma → Tedarikçiler): cari (unvan, vergi, adres, yetkili) + üç harfli tekil kod (müşteri koduyla aynı öneri kuralı, ayrı ad alanı)
   + yapabildiği dış prosesler + "Fason talaşlı işleme yapar" işareti. Başlangıçta onaysızdır.
2. **Gönderilecekler** (Üretim → Dış proses): üretimdeki iş emirlerinin yapılışı *Dış proses* veya *Fason* olan miktarlı adımları; kalan gönderilebilir adet =
   adımın kullanılabilir adedi − (GKK kararı verilmiş + dışarıdaki + GKK bekleyen).
3. **Gönder** (`external.dispatches.create`): onaylı ve o işi yapabilen tedarikçi (dış proseste adımın türü kartta seçili; fasonda fason işareti), adet,
   gidiş, beklenen dönüş, irsaliye no, not. Numara `DP-2026-0001`. İlk gönderim adımı başlatır. FM-036 formu ayrıntıdan iki nüsha basılır.
4. **Dönüş kaydı** (`external.receipts.receive`): gelen adet (dönmemiş adedi aşamaz), tarih, dönüş irsaliyesi, sertifika no. Numara `GKK-2026-0001`.
   Gönderilen adedin tamamı dönünce gönderim *Hepsi döndü* olur.
5. **GKK kararı** (`external.receipts.decide-quality`): kabul + ret = gelen adet; ret gerekçe ister ve UYG açar. Kararı veren hesap Tanımlar → Personel'de
   kalite bölümündeki bir personele bağlı olmalıdır (UYG'de tespit eden o kişidir).
6. **Kapanış:** önceki adımlar bitmiş, gönderilen bütün partiler dönmüş ve GKK kararı verilmiş, kullanılabilir adedin tamamı işlenmiş ve açık UYG yoksa adım
   kendiliğinden biter (UYG kararından sonra da yeniden denenir). Son adımsa iş emri tamamlanır.
7. **İptal:** dönüşü kaydedilmemiş açık gönderim gerekçeyle iptal edilir; adet yeniden gönderilebilir. Numara kayıtta kalır.

## Kurallar
- B05 Kabul: 100 gönderilen parçanın 40'ı döner, 35'i kabul edilirse sonraki adım en fazla 35 kullanabilir (entegrasyon testi).
- Dış proses / fason adımı tabletten işlenmez (`EXTERNAL_FROM_OFFICE`); tabletten önceden adet girilmiş eski adımlar tablette kalır.
- Gönderim ve dönüş iş emri satırını kilitler (önce iş emri, sonra kayıt): aynı anda iki gönderim kalan adedi aşamaz.
- Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir (`purchasing.supplier.*`, `external.dispatch.created/.cancelled/.closed`,
  `external.receipt.received/.quality-decided`, adım başlama/bitişi `source:'external'`).
- Dış proses ekranı: dışarıdaki parçalar tablosu (parça, işlem, standart, firma, dönen/gönderilen, gidiş, beklenen dönüş, gecikme), gönderilecekler,
  GKK bekleyenler, geçmiş.

## Tablolar (migration `20261124000100-suppliers-external-dispatches.js`)
`purchasing.suppliers`, `purchasing.supplier_process_types`, `external.dispatches`, `external.receipts`; `quality.nonconformances.source` 'incoming' eklendi
(bu kaynak ayar / adet kaydına bağlanmaz). 8 yeni izin yalnız `system_admin` rolüne verilir (Q13).

## Henüz yok
Depo modülü ve köprüsü (K-078), eksik dönüş / kayıp kapatma, dış proses siparişi (`external.orders`), e-posta takibi, tedarikçi değerlendirme, takip tablosunda
dış proses firması ve GKK no sütunlarının doldurulması, Ana Sayfa'da geciken gönderim uyarısı.
