# Tezgâh bakımı (machines)

Durum: **KISMEN UYGULANDI** (Adım 23, K-106). Schema: `system`.

- Uygulandı: bakım planı (`system.maintenance_plans`) ve bakım / arıza emri (`system.maintenance_orders`): `maintenance.js`; uçlar `/api/v1/machines`
  (`/status`, `/maintenance-plans`, `/maintenance-orders`). Tezgâh kilidi `buildMaintenanceGuard` ile `production` atölye komutlarında.
- Makine ve tezgâh grubu tanımları `settings` modülündedir (`/api/v1/settings/machines`, `/machine-groups`).
- Uygulandı (Adım 25, K-108): `calendars.js` — firma çalışma takvimi (`GET /calendars/default`; haftalık vardiyalar, tatil / özel gün komutları) ve production çizelgesine takvim + bakım engelleri (`buildScheduleInputs`).
- Planlandı: `service.js` `executeCommand` (PlannedFeatureError).

Ayrıntı: `docs/implementation/023-tezgah-bakimi.md`. Diğer modüller bu modüle yalnız `index.js` üzerinden erişir.
