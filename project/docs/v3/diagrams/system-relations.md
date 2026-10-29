# system ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  system_users ||--o{ system_user_roles : "user_id"
  system_roles ||--o{ system_user_roles : "role_id"
  system_roles ||--o{ system_role_permissions : "role_id"
  system_permissions ||--o{ system_role_permissions : "permission_id"
  system_users ||--o{ system_sessions : "user_id"
  system_sessions ||--o{ system_refresh_tokens : "session_id"
  system_refresh_tokens o|--o{ system_refresh_tokens : "replaced_by_id"
  system_users ||--o{ system_password_reset_tokens : "user_id"
  system_users ||--o{ system_mfa_credentials : "user_id"
  system_users ||--o{ system_mfa_recovery_codes : "user_id"
  system_machine_groups ||--o{ system_machines : "group_id"
  system_work_calendars o|--o{ system_machines : "calendar_id"
  system_users ||--o{ system_operator_skills : "user_id"
  system_machine_groups ||--o{ system_operator_skills : "machine_group_id"
  system_work_calendars ||--o{ system_calendar_shifts : "calendar_id"
  system_work_calendars ||--o{ system_holidays : "calendar_id"
  system_machines o|--o{ system_maintenance_plans : "machine_id"
  system_machine_groups o|--o{ system_maintenance_plans : "group_id"
  system_machines ||--o{ system_maintenance_orders : "machine_id"
  system_maintenance_plans o|--o{ system_maintenance_orders : "plan_id"
  system_users o|--o{ system_maintenance_orders : "done_by"
```