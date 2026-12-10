# Modül uygulama rehberi

Modül listesi fiziksel uygulama değil, sorumluluk sözleşmesidir. Her module ait contract.json tüm hedef eylemleri ve izinlerini listeler.

## auth — Kimlik ve oturum
Schema: system; faz V1. Kaynaklar: sessions, passwords, mfa.
API: backend/src/modules/auth/contract.json. UI: frontend/src/features/auth/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## users — Kullanıcı rol izin ve yetkinlik
Schema: system; faz V1. Kaynaklar: users, roles, permissions, skills.
API: backend/src/modules/users/contract.json. UI: frontend/src/features/users/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## machines — Tezgah istasyon takvim ve bakım
Schema: system; faz V1. Kaynaklar: machines, machine-groups, calendars, maintenance-plans, maintenance-orders.
API: backend/src/modules/machines/contract.json. UI: frontend/src/features/machines/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## production — Parça revizyon rota iş emri
Schema: production; faz V1. Kaynaklar: parts, part-revisions, routings, boms, work-orders, operations.
API: backend/src/modules/production/contract.json. UI: frontend/src/features/production/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## planning — Kapasite ve çizelgeleme
Schema: production; faz V3. Kaynaklar: schedule-slots.
API: backend/src/modules/planning/contract.json. UI: frontend/src/features/planning/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## mes — Operatör vardiya ve canlı üretim
Schema: mes; faz V1. Kaynaklar: shifts, assignments, operation-runs, production-reports, downtime, machine-state, oee, sync-conflicts.
API: backend/src/modules/mes/contract.json. UI: frontend/src/features/mes/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## ingest — Cihaz kimliği ve tezgah veri kabulü
Schema: mes; faz V2. Kaynaklar: devices, machine-events, heartbeats.
API: backend/src/modules/ingest/contract.json. UI: frontend/src/features/ingest/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## stock — Stok lot hareket rezerv ve cihaz
Schema: stock; faz V1. Kaynaklar: items, units, warehouses, locations, lots, movements, reservations, material-issues, stocktakes, transfers, instruments, calibrations, tool-loans, tool-life.
API: backend/src/modules/stock/contract.json. UI: frontend/src/features/stock/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## quality — Kontrol uygunsuzluk ve kalite yönetimi
Schema: quality; faz V1. Kaynaklar: control-plans, inspections, fai-reports, nonconformances, holds, scrap, corrective-actions, cmm-programs, column-mappings, documents, audits, risks, management-reviews, suspect-material.
API: backend/src/modules/quality/contract.json. UI: frontend/src/features/quality/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## purchasing — Tedarik satın alma ve mal kabul
Schema: purchasing; faz V2. Kaynaklar: suppliers, supplier-approvals, evaluations, requests, supplier-quotes, orders, goods-receipts.
API: backend/src/modules/purchasing/contract.json. UI: frontend/src/features/purchasing/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## sales — Müşteri teklif sipariş sevkiyat
Schema: sales; faz V1. Kaynaklar: customers, customer-requirements, quotes, orders, shipments, returns.
Akış: teklif → sipariş. quotes V1 kapsamındadır (K-031, 2 Kasım 2026; önceden V3); sipariş kabul edilmiş tekliften `convert-quote` workflow'u ile doğar ve teklif snapshot'ı korunur.
API: backend/src/modules/sales/contract.json. UI: frontend/src/features/sales/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## external — Fason sevk dönüş ve e-posta
Schema: external; faz V1_KOSULLU. Kaynaklar: process-types, orders, dispatches, receipts, emails, unmatched-emails.
API: backend/src/modules/external/contract.json. UI: frontend/src/features/external/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## accounting — Cari kimliği ve genel muhasebe
Schema: accounting; faz V3. Kaynaklar: parties, accounts, periods, journals, account-mappings, opening-balances, invoices, payments, bank-accounts, bank-transactions, cheques-notes, reconciliations, costs, cost-rates, fixed-assets, depreciation, vat-reports, e-documents.
API: backend/src/modules/accounting/contract.json. UI: frontend/src/features/accounting/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## dashboard — Yetkili özet ve iş takip görünümü
Schema: core; faz V1. Kaynaklar: summary, job-tracking, preferences.
API: backend/src/modules/dashboard/contract.json. UI: frontend/src/features/dashboard/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## notifications — Bildirim görev ve iç talepler
Schema: core; faz V1. Kaynaklar: notifications, preferences, tasks, internal-requests.
API: backend/src/modules/notifications/contract.json. UI: frontend/src/features/notifications/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## files — Özel belge ve sürüm erişimi
Schema: core; faz V1. Kaynaklar: files.
API: backend/src/modules/files/contract.json. UI: frontend/src/features/files/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## audit — Değişiklik ve hassas okuma izi
Schema: core; faz V1. Kaynaklar: audit-logs, access-logs.
API: backend/src/modules/audit/contract.json. UI: frontend/src/features/audit/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## reports — Yetkili asenkron PDF Excel raporları
Schema: core; faz V1. Kaynaklar: report-jobs.
API: backend/src/modules/reports/contract.json. UI: frontend/src/features/reports/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## search — Kayıt ve alan yetkili global arama
Schema: core; faz V1. Kaynaklar: search, saved-filters.
API: backend/src/modules/search/contract.json. UI: frontend/src/features/search/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.

## settings — Platform ayar ve işletim görünümü
Schema: core; faz V1. Kaynaklar: settings, definitions, failed-deliveries, retention-policies.
API: backend/src/modules/settings/contract.json. UI: frontend/src/features/settings/pages/. Veri: data-dictionary.md.
Doğrulama: endpoint izni + kayıt yetkisi + alan filtresi; her mutasyonda audit; business olayında outbox. Dosya/rapor indirmelerinde tekrar yetki kontrolü.
