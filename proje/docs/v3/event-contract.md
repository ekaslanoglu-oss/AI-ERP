## 9 Outbox ve worker için uygulanacak sözleşme

Outbox sistemin defterine “ne oldu” yazmaktır. Worker bu olayın gerektirdiği işi yürütür. Tablonun varlığı tek başına tekrar güvenliği veya doğru sıra sağlamaz.

Önerilen kayıtlar:

- `outbox_events`: event_id, type, schema_version, aggregate_type/id/version, payload, occurred_at, correlation_id, actor_id.
- `event_deliveries`: event_id + subscriber unique; status, attempts, next_attempt_at, lease_until, last_error, processed_at. Abone kataloğu sürümlüdür; yeni abone eklemek geçmiş olayları kendiliğinden tekrar çalıştırmaz.
- `processed_events`: abonenin DB etkisiyle aynı transaction’da unique işlenme kanıtı; delivery ile birleştirilip birleştirilmeyeceği DDL’de seçilir.
- `external_deliveries`: alıcı/sağlayıcı, payload snapshot, idempotency key, provider_reference, gönderim/teslim/belirsiz/hata durumu.

Önerilen işlem: İş verisi ve olay commit edilir. Dağıtıcı olay için delivery kayıtlarını oluşturur. Worker bir delivery’yi kilit/lease ile alır. DB etkisi ve processed kaydı beraber commit edilir. Dış gönderim DB transaction’ının dışında yapılır; sonuç kayıt altına alınır. Süresi dolmuş lease yeniden alınabilir; yeniden işleme unique kurallarıyla güvenli olur.

Kritik ilkeler: Business işlemde Redis’e yazma zorunluluğu yok; afterCommit tek başına kalıcı outbox yerine geçmez. Dead-letter ekranında olay, hata, deneme ve replay gerekçesi görünür. Aynı olayı elle tekrar başlatmak çift stok veya fatura üretmez. Olay payload’ları parola, token veya gereksiz kişisel veri taşımaz. WebSocket bildirimi kalıcı olayın kendisi değildir; bağlantı geri gelince REST üzerinden güncel veri yeniden okunur. Redis Pub/Sub kaçırılmış mesajı geri getirmez [T5].

