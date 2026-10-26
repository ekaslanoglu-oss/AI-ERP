# production ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  sales_customers o|--o{ production_parts : "customer_id"
  production_parts ||--o{ production_part_revisions : "part_id"
  core_file_versions o|--o{ production_part_revisions : "drawing_version_id"
  system_users o|--o{ production_part_revisions : "released_by"
  production_part_revisions ||--o{ production_routings : "part_revision_id"
  production_routings ||--o{ production_routing_steps : "routing_id"
  system_machine_groups o|--o{ production_routing_steps : "machine_group_id"
  production_routing_steps ||--o{ production_routing_step_tools : "step_id"
  stock_items ||--o{ production_routing_step_tools : "item_id"
  production_part_revisions ||--o{ production_boms : "part_revision_id"
  stock_items ||--o{ production_boms : "item_id"
  stock_units ||--o{ production_boms : "unit_id"
  sales_order_lines o|--o{ production_work_orders : "order_line_id"
  production_work_orders o|--o{ production_work_orders : "parent_id"
  production_part_revisions ||--o{ production_work_orders : "part_revision_id"
  production_work_orders ||--o{ production_work_order_operations : "work_order_id"
  system_machines o|--o{ production_work_order_operations : "machine_id"
  system_users o|--o{ production_work_order_operations : "assigned_operator_id"
  production_work_orders ||--o{ production_work_order_materials : "work_order_id"
  stock_items ||--o{ production_work_order_materials : "item_id"
  stock_units ||--o{ production_work_order_materials : "unit_id"
  production_work_order_operations ||--o{ production_work_order_operation_tools : "operation_id"
  stock_items ||--o{ production_work_order_operation_tools : "item_id"
  production_work_order_operations ||--o{ production_work_order_characteristics : "operation_id"
  quality_characteristics o|--o{ production_work_order_characteristics : "source_characteristic_id"
  production_work_order_operations ||--o{ production_operation_transfers : "from_operation_id"
  production_work_order_operations ||--o{ production_operation_transfers : "to_operation_id"
  production_work_orders ||--o{ production_work_order_status_history : "work_order_id"
  system_users ||--o{ production_work_order_status_history : "actor_id"
  production_work_order_operations ||--o{ production_schedule_slots : "operation_id"
  system_machines ||--o{ production_schedule_slots : "machine_id"
```