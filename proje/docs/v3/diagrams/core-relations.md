# core ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  system_users o|--o{ core_audit_logs : "actor_id"
  system_users ||--o{ core_access_logs : "user_id"
  core_outbox_events ||--o{ core_event_deliveries : "event_id"
  core_outbox_events ||--o{ core_processed_events : "event_id"
  core_outbox_events o|--o{ core_external_deliveries : "event_id"
  core_files ||--o{ core_file_versions : "file_id"
  core_file_versions ||--o{ core_file_links : "file_version_id"
  core_file_versions ||--o{ core_file_scans : "file_version_id"
  core_definition_lists ||--o{ core_definition_values : "list_id"
  system_users ||--o{ core_notifications : "recipient_id"
  core_outbox_events o|--o{ core_notifications : "event_id"
  system_users ||--o{ core_notification_preferences : "user_id"
  system_users o|--o{ core_tasks : "assignee_id"
  system_users ||--o{ core_internal_requests : "requester_id"
  system_users ||--o{ core_report_jobs : "requester_id"
  core_files o|--o{ core_report_jobs : "output_file_id"
  system_users ||--o{ core_saved_filters : "user_id"
  system_users ||--o{ core_dashboard_preferences : "user_id"
```