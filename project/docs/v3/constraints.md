# Veritabanı kısıtları ve eşzamanlılık

Bu kısıtlar migration yazılırken alan adlarıyla birlikte uygulanacak. Model validation tek başına yeterli değildir.

| Veri | Unique / check / kilit |
|---|---|
| users | normalize edilmiş email unique; aktif olmayan kullanıcı silinmez |
| role_permissions / user_roles | çift FK unique |
| refresh_tokens | token_hash unique; family ve session indeksleri; rotation satır kilidi |
| machines | code unique; tek aktif operation_run için partial unique/uygun kilit |
| revisions | part_id + revision unique; RELEASED revision güncelleme koruması |
| routing_steps / operations | parent + step_no unique |
| work_orders | number unique; quantity > 0; version ile güncelleme; parent döngüsü engeli |
| boms / materials | miktar ve dönüşüm pozitif; ondalık Number ile yuvarlanmaz |
| order_lines | delivered_qty 0..quantity; fazla sevk toleransı varsa açık politika |
| operation_transfers | aktarım önceki kabul edilmiş iyi miktarı aşmaz; satır kilidi |
| stock.movements | operation_key unique; ters hareket orijinal kayda bağlı; UPDATE/DELETE yok |
| reservations | aynı iş/lot ihtiyacı için tek aktif rezerv; kullanılabilir stok kilit altında hesaplanır |
| lot_genealogy | input/output farklı; miktar > 0; iş emri ve hareketlere tutarlılık |
| inspection measurements | sample + characteristic + correction zinciri; olumsuz gerçek ölçüm silinmez |
| signatures | entity/type/version/user/meaning unique adayı; hazırlanmış snapshot hash |
| dispatch/receipt/shipment | kalem toplamları kilit altında; aynı kaynak ve idempotency ile tek etki |
| journal | source + posting_kind + mapping_version unique; toplam borç/alacak deferred denetim; kilitli dönem |
| payments | allocation toplamı ödeme ve fatura kalanını aşmaz |
| event_deliveries / processed | event_id + subscriber unique |
| idempotency | scope + key unique; body hash çakışması 409 |
| ingest_receipts | stream + seq unique; ACK yalnız commit sonrası kesintisiz sınır |
| machine_events | partition alanı dahil PK; global dedup ingest_receipts içinde |
| machine_state | machine_id unique; yeni olaydan eskiye geri yazma engeli |
| files | id ayrı, sürüm no file bazında unique; hash dedup yetkiyi devralmaz |
| email | mailbox/UIDVALIDITY/UID unique; Message-ID yoksa kontrollü fallback |
| schedule_slots | starts_at < ends_at; makine zaman çakışması exclusion veya kilitli kontrol |

Her FK için kullanım odaklı indeks planı; tüm kolonlara kör indeks yok. Varsayılan CHECK ile durum listeleri; uygulama ve migration aynı sözleşmeyi kullanır. App rolü owner değildir. Partition bakım işi worker'a genel DDL yetkisi vermez. Soft delete yalnız uygun ana verilerde, unique koşulu açık.
