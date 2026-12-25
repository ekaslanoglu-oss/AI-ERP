# Adım 48 — Genel arama (K-135, 25 Aralık 2026)

- Üst çubuktaki kutu kayıtları ve ekranları bulur; tıklayınca (ya da Enter) kayıt açılır. Ctrl+K ile odaklanır; telefonda da görünür.
- `GET /api/v1/search/search?q=` → `{groups:[{type,more,items:[{id,title,text}]}],failed}`. Ayrı izin yok; oturum yeter, sonuçlar izne göre süzülür. Yayımlanmamış doküman yalnız hazırlayan / onaylayana çıkar.
- Her modül kendi `search.js` dosyasında arar; `search/sources.js` toplar. Bir kaynak okunamazsa diğerleri gelir.
- `core/search.js`: Türkçe harf katlama (`ÖRNEK` = `ornek`), kelimelerin hepsi geçmeli, en az 2 harf, tür başına 6 sonuç. Numarası aynı olan kayıt en üstte.
- Ekranlar `initialId` alır; Depo sekmeyi açıp kartı / lotu süzer, Müşteriler satırı açar.

Aranmayanlar: şüpheli malzeme, kalite blokajı, bakım emri, hedefler, personel ve kullanıcılar (kendi ekranlarında aranır). Yapılmadı: kayıtlı süzgeçler.
