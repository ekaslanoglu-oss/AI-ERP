# Migration yürütme sırası
1. İzole DB, migration rolü, lock ve metadata tablosu.
2. 10 schema; temel kimlik, roller/izinler, core teknik tablolar.
3. Onaylanan V1 temel tablolar; parties ve gereken supplier referansları temel kapsamda.
4. Ana veri ve iş tabloları; tüm hedef tablolar mevcut olduktan sonra FKlar.
5. Unique/check/indeksler, immutable guard ve gerekli deferred constraint.
6. İdempotent teknik seed, migration sonrası smoke ve rollback/restore provası.

Numaralı plan belgeleri SQL çalışma sırası değildir. Gerçek dependency sırası catalogs/phase-dependencies.json ile gözden geçirilir. Production sync/alter/force yok. Model.init ve association kodu migrationdan ayrı tablo yaratmaz. Henüz çalıştırılabilir migration veya migration runner yok; önce system/core dilimi uygulanacak.
