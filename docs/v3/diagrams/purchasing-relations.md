# purchasing ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  accounting_parties ||--o{ purchasing_suppliers : "party_id"
  purchasing_suppliers ||--o{ purchasing_supplier_approvals : "supplier_id"
  core_file_versions ||--o{ purchasing_supplier_approvals : "certificate_version_id"
  purchasing_suppliers ||--o{ purchasing_supplier_evaluations : "supplier_id"
  stock_items ||--o{ purchasing_requests : "item_id"
  production_work_orders o|--o{ purchasing_requests : "work_order_id"
  purchasing_suppliers ||--o{ purchasing_supplier_quotes : "supplier_id"
  purchasing_supplier_quotes ||--o{ purchasing_supplier_quote_lines : "quote_id"
  stock_items ||--o{ purchasing_supplier_quote_lines : "item_id"
  purchasing_suppliers ||--o{ purchasing_orders : "supplier_id"
  purchasing_orders ||--o{ purchasing_order_lines : "order_id"
  stock_items o|--o{ purchasing_order_lines : "item_id"
  purchasing_requests o|--o{ purchasing_order_lines : "request_id"
  purchasing_suppliers ||--o{ purchasing_goods_receipts : "supplier_id"
  purchasing_goods_receipts ||--o{ purchasing_goods_receipt_lines : "receipt_id"
  purchasing_order_lines o|--o{ purchasing_goods_receipt_lines : "order_line_id"
  stock_lots ||--o{ purchasing_goods_receipt_lines : "lot_id"
```