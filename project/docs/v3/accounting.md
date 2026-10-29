## 14 Muhasebe ve e-dönüşüm

Mevcut programın yerini alma hedefi korunur fakat bağımsız bir teslim paketi olarak planlanmalıdır. Kaynak belgedeki hesap kodları örnektir. Bu rapor mali kayıt talimatı veya mevzuat uygunluk onayı değildir. Mali müşavir; belge türü, hesap eşleme, KDV/tevkifat, döviz, amortisman, dönem açma/kapama ve eski sistemle mutabakat kurallarını onaylar.

Teknik kurallar: fiş satırlarıyla başlık atomik; borç/alacak dengesi para birimi/değerleme kuralına göre kontrol; source_type/source_id/posting_kind/mapping_version ile tekrar engeli; posted kayıtlar ters/düzeltme fişiyle ele alınır; kilitli dönem hem service hem DB katmanında korunur. FIFO veya ağırlıklı ortalama seçimi ve sonradan gelen fason faturası maliyet farkının nereye yansıtılacağı açık olmalı. “Her olaydan doğrudan fiş üret” belirsizliğini ortadan kaldırmak için onaylı posting kataloğu gerekir.

E-belge: sağlayıcı seçimi, sandbox, API credentials, request id, external id, durum geçmişi, imzalı XML/PDF ve hata mutabakatı. Timeout sonrası belgeyi yeniden üretip göndermek yerine sağlayıcıda aynı request/reference sorgulanır. Mock sağlayıcı ile test tamamlanması gerçek e-belge kabulü değildir. E-defter, e-fatura ile aynı XML formatı varsayılmaz; imza/berat akışı seçilen sağlayıcı ve mali müşavirle kesinleştirilir.

