# Paket 10.7 — ADMASOL bağımsız kurtarma
Bu paket yalnızca project/tools/admasol-recovery ve bu kurulum notunu ekler. 10.6.1 ile gelen mevcut backend, frontend, modüller, migration'lar, .env ve Windows kurulumuna dokunmaz. Aktif ERP'nin otomatik başlangıcını tamamlamak 10.7 için gerekli değildir.

Kurulum: ZIP içindeki project klasörünü C:\Users\emrel\Desktop\project konumuna birleştirin. Ayrı ürün olarak verilen ZIP'i herhangi bir özel klasöre açarak da çalıştırabilirsiniz. İkisini birden kopyalamak gerekmez.

```powershell
cd C:\Users\emrel\Desktop\project\project\tools\admasol-recovery
node --test test/*.test.mjs
.\ADMASOL-Recovery.cmd
```

Yeni PostgreSQL hedefi, arşiv biçimi, kullanıcı adımları ve gerçek Windows kabulü için tools/admasol-recovery/OKU-BENI.md dosyasını okuyun.

Yeni npm bağımlılığı, migration ve frontend build yok. Eski uygulamalar olduğu gibi korunur. Gerçek Windows PostgreSQL geri yükleme kabulü bekliyor.
