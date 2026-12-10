# external ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  purchasing_suppliers ||--o{ external_orders : "supplier_id"
  external_process_types ||--o{ external_orders : "process_type_id"
  purchasing_orders o|--o{ external_orders : "purchase_order_id"
  external_orders ||--o{ external_order_items : "order_id"
  production_work_order_operations ||--o{ external_order_items : "operation_id"
  external_orders ||--o{ external_dispatches : "order_id"
  external_dispatches ||--o{ external_dispatch_lines : "dispatch_id"
  external_order_items ||--o{ external_dispatch_lines : "order_item_id"
  stock_lots o|--o{ external_dispatch_lines : "lot_id"
  external_orders ||--o{ external_receipts : "order_id"
  external_receipts ||--o{ external_receipt_lines : "receipt_id"
  external_dispatch_lines ||--o{ external_receipt_lines : "dispatch_line_id"
  quality_inspections o|--o{ external_receipt_lines : "inspection_id"
  external_orders o|--o{ external_process_emails : "order_id"
  core_file_versions ||--o{ external_process_emails : "body_version_id"
  external_process_emails ||--o{ external_unmatched_emails : "email_id"
  system_users o|--o{ external_unmatched_emails : "resolved_by"
```