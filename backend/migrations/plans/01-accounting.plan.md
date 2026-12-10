# accounting migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `parties`: V1 — Ortak ticari taraf kimliği; V1 ana veri
- `party_addresses`: V1 — Ticari taraf adresi
- `party_contacts`: V1 — Ticari yetkili kişisel iletişim
- `accounts`: V3 — Hesap planı
- `periods`: V3 — Dönem ve kilit
- `journal_entries`: V3 — Yevmiye fiş başlığı
- `journal_lines`: V3 — Borç alacak satırı
- `account_mappings`: V3 — Onaylı sürümlü muhasebe eşleme
- `opening_balances`: V3 — Eski sistem açılış aktarımı
- `invoices`: V3 — Alış satış iade faturası
- `invoice_lines`: V3 — Fatura miktar vergi fiyat satırı
- `invoice_matches`: V3 — Sipariş kabul fatura üçlü eşleşme
- `waybills`: V3 — Resmi sevk belgesi durumu
- `payments`: V3 — Tahsilat veya ödeme
- `payment_allocations`: V3 — Ödemenin faturalara dağılımı
- `bank_accounts`: V3 — Kasa veya banka hesabı
- `bank_transactions`: V3 — Banka/kasa hareketi
- `cheques_notes`: V3 — Çek senet durum ve vade
- `reconciliations`: V3 — Cari veya banka mutabakatı
- `cost_rates`: V3 — Tarihe bağlı işçilik ve makine oranı
- `cost_entries`: V3 — İş emri gerçek maliyet bileşeni
- `cost_parameters`: V3 — Teklif maliyet politika sürümü
- `fixed_assets`: V3 — Sabit kıymet kartı
- `depreciation_runs`: V3 — Dönem amortisman çalıştırması
- `vat_returns`: V3 — Vergi hazırlık raporu snapshot
- `exchange_rates`: V3 — Kaynak ve güne bağlı döviz kuru
- `e_documents`: V3 — E-belge gönderim ve mutabakat
- `e_document_status_history`: V3 — Sağlayıcı durum geçmişi

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
