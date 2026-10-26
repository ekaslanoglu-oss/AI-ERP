# mes ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  mes_shift_templates ||--o{ mes_shifts : "template_id"
  system_users o|--o{ mes_shifts : "supervisor_id"
  mes_shifts ||--o{ mes_shift_breaks : "shift_id"
  mes_shifts ||--o{ mes_shift_assignments : "shift_id"
  system_users ||--o{ mes_shift_assignments : "user_id"
  system_machines ||--o{ mes_shift_assignments : "machine_id"
  production_work_order_operations ||--o{ mes_shift_handovers : "operation_id"
  mes_shifts ||--o{ mes_shift_handovers : "from_shift_id"
  mes_shifts ||--o{ mes_shift_handovers : "to_shift_id"
  mes_shifts ||--o{ mes_attendance : "shift_id"
  system_users ||--o{ mes_attendance : "user_id"
  production_work_order_operations ||--o{ mes_operation_runs : "operation_id"
  system_machines ||--o{ mes_operation_runs : "machine_id"
  system_users ||--o{ mes_operation_runs : "operator_id"
  mes_shifts o|--o{ mes_operation_runs : "shift_id"
  mes_operation_runs ||--o{ mes_production_reports : "run_id"
  system_machines ||--o{ mes_downtime_logs : "machine_id"
  mes_downtime_reasons o|--o{ mes_downtime_logs : "reason_id"
  system_maintenance_orders o|--o{ mes_downtime_logs : "maintenance_order_id"
  mes_edge_devices ||--o{ mes_edge_streams : "device_id"
  system_machines ||--o{ mes_machine_connections : "machine_id"
  mes_edge_devices ||--o{ mes_machine_connections : "device_id"
  mes_edge_streams ||--o{ mes_ingest_receipts : "stream_id"
  system_machines ||--o{ mes_machine_events : "machine_id"
  mes_edge_streams ||--o{ mes_machine_events : "stream_id"
  system_machines ||--o{ mes_machine_state : "machine_id"
  production_work_order_operations o|--o{ mes_machine_state : "operation_id"
  system_machines ||--o{ mes_machine_oee_daily : "machine_id"
  system_users ||--o{ mes_sync_conflicts : "user_id"
  production_work_order_operations o|--o{ mes_sync_conflicts : "operation_id"
```