# Eski ZIP → v3
1495 eski proje dosyası catalogs/legacy-map.json içinde hash ve geçiş yönüyle listelendi. Bu kayıt semantik olarak doğrulanmış birebir model rename listesi değildir. Özellikle bölünen modüller elle değerlendirilir. Eski ZIPte Outbox, worker, workflow ve merkezi models zaten vardı; yeniymiş gibi sunulmaz.

Yeni düzen; satış/muhasebe ayrımını, Edge sürecini, tabloların schema/sahip/faz tanımını, açık iş kararlarını ve atomik modüller arası iş akışlarını somutlaştırır. Eski taslakların gereksiz olanları silme işlemi bu pakette yapılmaz. Aynı modelin eski ve yeni taslak dosyalarını otomatik glob ile register etmeyin; model-registry listesi gerçek Model.init uygulandıktan sonra açıkça kurulmalı.
