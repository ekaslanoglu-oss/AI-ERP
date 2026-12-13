# Tezgâh bakımı (machines)

Durum: **KISMEN UYGULANDI** (Adım 23, K-106). Schema: `system`.

- Uygulandı: bakım planı (`system.maintenance_plans`) ve bakım / arıza emri (`system.maintenance_orders`): `maintenance.js`; uçlar `/api/v1/machines`
  (`/status`, `/maintenance-plans`, `/maintenance-orders`). Tezgâh kilidi `buildMaintenanceGuard` ile `production` atölye komutlarında.
- Makine ve tezgâh grubu tanımları `settings` modülündedir (`/api/v1/settings/machines`, `/machine-groups`).
- Planlandı: `calendars` (501), `service.js` `executeCommand` (PlannedFeatureError).

Ayrıntı: `docs/implementation/023-tezgah-bakimi.md`. Diğer modüller bu modüle yalnız `index.js` üzerinden erişir.
