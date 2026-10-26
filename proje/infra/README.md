# Dağıtım planı — çalıştırılabilir deploy paketi değildir

| Süreç | Rol | Readiness |
|---|---|---|
| web/reverse proxy | statik frontend ve aynı-origin /api yönlendirme | sürüm ve statik dosya |
| API | Express, tek Sequelize pool | DB SELECT ve gerekli migration seviyesi |
| worker | Outbox, bildirim, export, email | DB ve Redis; geciken teslim alarmı |
| PostgreSQL | asıl iş ve kalıcı teslim kayıtları | backup/PITR ve restore testi |
| Redis | kuyruk/lease/geçici koordinasyon | DBden yeniden üretilebilir işler |
| private object store | teknik resim, kalite kanıtı | sürüm/şifreleme/erişim ve restore testi |
| Edge | sahada bağımsız daemon | spool gecikmesi/disk ve cihaz bağlantısı |

Netlify/Render/Neon mevcut deneme ortamıdır, hassas müşteri verisi için onaylanmış üretim kararı değildir. Veri sınıfı, ülke/bölge ve müşteri sözleşmesi netleşmeden teknik resim taşınmaz. Üretim oturumu için aynı-origin domain tercihinin uygulanması gerekir; CORS güvenlik/kimlik denetiminin yerini tutmaz.

Release: CI lint/test/build → izole DBde migration/geri uyumluluk → tek migration runner kilidi → API/worker rollout → smoke → alarm gözlemi. Expand/contract ile eski süreç yeni şemada çalışabilir; tehlikeli down yerine forward fix. Çıktı sürümleri commit SHA ile eşleştirilir.

Restore: DB PITR + dosya sürümleri birlikte hedef zamana döner; yetkili kurtarma testi ve ölçülmüş RPO/RTO. Yalnız gecelik dosya yedeği 15 dk RPO sağlamaz. Secret manager/çevre değişkeni kullanılır. Runtime DB rolü schema owner değildir. Partition DDL ayrı bakım rolünde.

Log/metric: requestId, latency p95, 5xx, pool saturation, outbox oldest age, worker attempts/deadletters, Edge seq gap, file quarantine, backup age. Kullanıcı ve dosya sırları loglanmaz. Alarm eşikleri ölçümle ayarlanır.

Gerçek Dockerfile/Compose/CI üretmek için mevcut package/lock ve hedef sağlayıcı önce incelenecek. Bu pakette sahte çalışan deploy tanımı yok.
