# Edge Gateway — ayrı saha süreci
V2 adayı. Backend/API internet erişimi kesilse de SQLite spool kalıcıdır. Kimlik kullanıcı JWT değil cihaz kimliğidir. CNC protokolü gerçek makineyle doğrulanmadan destek iddiası yok.
Her stream reboot/counter reset için yeni stream_id; seq artan integer, event_id UUID. Cihaz zamanı ve sunucu kabul zamanı ayrı. ACK yalnız DB commit edilmiş kesintisiz seq sınırı. Gap varsa sonraki paket saklanabilir fakat ACK gap üzerinden atlamaz. Restart/replay/disk dolu/yanlış saat/duplicate testleri zorunludur. Eski olay güncel machine_state değerini geriye götürmez.
Ham ağ hatası veriyi silmez; retry backoff, sınır/alarmlar, operatöre spool kapasitesi görünürlüğü gerekir. Saha kurulumu, VLAN, sertifika rotasyonu ve lisanslar müşteri kararıdır.
