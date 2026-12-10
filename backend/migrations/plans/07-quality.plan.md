# quality migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `control_plans`: V1 — Revizyona bağlı kalite planı
- `characteristics`: V1 — Balonlu ölçüm gereksinimi
- `inspections`: V1 — GKK FAI proses final kontrol
- `inspection_samples`: V1 — Muayene örnek parça numarası
- `measurements`: V1 — Ham ölçüm delili; düzeltme yeni kayıt
- `fai_reports`: V1 — FAI rapor kimliği ve durumu
- `nonconformances`: V1 — Etkilenen lot ve miktarın uygunsuzluğu
- `nonconformance_decisions`: V1 — Onaylı disposition ve müşteri sapması
- `quality_holds`: V1 — Sevkiyat veya kullanım blokajı
- `scrap_records`: V1 — Hurda bildirimi ve onayı
- `corrective_actions`: V2 — CAPA kök neden ve etkinlik
- `capa_evidence`: V2 — Faaliyet ve etkinlik delili
- `reports`: V1 — CMM manuel rapor ve kanıt
- `cmm_programs`: V2 — Revizyonlu CMM programı
- `column_mappings`: V2 — CMM sütun eşleme şablonu
- `documents`: V2 — Kontrollü doküman kimliği
- `document_revisions`: V2 — Doküman yayın ve yürürlük
- `certificates`: V2 — Sertifika tür ve geçerlilik
- `audits`: V2 — İç dış kalite denetimi
- `audit_findings`: V2 — Denetim maddesi ve bulgu
- `signatures`: V1 — Onaylanmış kayıt sürümünün delili
- `risks`: V2 — Risk ve azaltıcı eylem
- `management_reviews`: V2 — Yönetim gözden geçirmesi
- `suspect_material_cases`: V2 — Şüpheli sahte malzeme incelemesi

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
