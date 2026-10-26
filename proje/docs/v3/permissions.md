# Yetki ve onay matrisi

İzin kataloğu catalogs/permissions.json içinde. Rol atamaları aşağıdaki başlangıç önerisine göre müşteriyle onaylanacak; bu dosya bütün izinleri otomatik vermeye yetkili seed değildir.

| Rol | Okuma kapsamı | Yazma ve onay sınırı |
|---|---|---|
| admin | Yönetim ve yetkili alanlar | Kullanıcı/rol/ayar; gündelik kalite onayı için otomatik bypass yok; MFA |
| manager | İzin verilen raporlar | Eşik aşımı/istisna onayı ayrı permission |
| planner | Üretim, stok uygunluğu, termin | İş emri/release, planlama; kalite kararı veremez |
| foreman | Atölye ve iş emri | Atama, vardiya, gerekçeli üretim düzeltme |
| operator | Kendi atanan işleri | Başlat/durdur/adet; maliyet ve kalite onayı yok |
| quality | GKK/FAI/final/NCR | Kendi hazırladığını onaylayamaz; sapma ayrı yetki |
| warehouse | Stok/lot/kabul/sevk | Onaylı miktar; kalite karantinasını bypass edemez |
| purchasing | Tedarikçi/PO/fason | Talep/sipariş, eşik onayı ayrı |
| sales | Müşteri/sipariş/sevk | Teklif/fiyat yetkisi ayrı; stok doğrudan değişmez |
| accountant | Muhasebe ve gerekli maliyet | Dönem, fiş, ödeme; kaynak üretim kaydı değiştiremez |
| external_process | Fason emir ve dönüş | E-posta eşleme; kalite kabulü ayrı |
| auditor | İzinli denetim kayıtları | Salt okuma, finans/kişisel alanlar ayrıca sınırlandırılır |

Endpoint izinleri, kayıt kapsamı, alan izinleri ve WS/rapor yetkisi ayrı katmanlardır. PIN tek başına kişiye tüm cihazların yetkisini vermez. Farklı onaycı kontrolü rol adıyla değil user_id ile yapılır. Kullanıcı pasif/rol iptalinde cache ve socket yetkisi geçersizleştirilir.
