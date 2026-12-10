## 22 Mimari güncellemesinin somut sırası

İncelemenin teknik sonucu: Express/Sequelize modüler monolit korunacak; yeni alanlar ve modül sınırları M83’e göre uyarlanacak; B01–B24 bulguları ilgili modülün tasarımında kapatılacak. Dosya adlarını çoğaltmak yerine çalışan ilk dilim hazırlanacak.

1. Güncel gerçek repo, package/lock, giriş dosyaları ve DB envanteri alınır. ZIP çalışan kodun üstüne kopyalanmaz.
2. `docs/decisions.md`, `architecture.md`, `module-catalog.md`, `requirements.md`, `state-machines.md`, `quantity-rules.md` bu raporla güncellenir. Onaylı ve açık maddeler etiketlenir.
3. `data-model.md` tablo sözlüğüne dönüştürülür: sahip modül, alan, tip, null, FK, unique/check, indeks, silme/saklama ve kaynağı. İlk migration grubuyla başlanır; bütün şema tahminle tek seferde üretilmez.
4. `api-contract.md`, `permissions.md`, olay ve idempotency sözleşmeleri uyumlu hâle getirilir; frontend ekran-kabul eşleştirmesi hazırlanır.
5. `backend/src/config/database.js` tek Sequelize instance’a uyarlanır; health ve graceful shutdown birlikte güncellenir. Uygulanmış migration ve veri varsa korunur.
6. CLI config, CommonJS migration sınırı, app/migrator rolleri ve test DB’si kurulur. Sync ile tablo kurmak yerine migration kullanılır.
7. Auth/RBAC/audit/outbox/file temelinden sonra bir sipariş kaleminin iş emrine dönüşüp kontrollü üretim ve sevke gitmesi kodlanır. Gerekli ekranlarıyla birlikte tamamlanır.
8. Edge, geniş kalite, e-posta ve muhasebe paketleri kendi uzman doğrulama ve kabul kapılarıyla eklenir.

Bu raporla toplu inceleme tamamlandı; müşteri iş kuralları ve barındırma onayları tamamlandı sayılmıyor. İlk kodlama görevi, güncel repository envanteri ve ilk migration/kimlik altyapısını bu kararlara göre hazırlamak olmalıdır.


