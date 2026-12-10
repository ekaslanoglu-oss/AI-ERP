# sales ilişki haritası

Mermaid kavramsal ER; gerçek FK listesi catalogs/relations.json içinde.

```mermaid
erDiagram
  accounting_parties ||--o{ sales_customers : "party_id"
  sales_customers ||--o{ sales_customer_requirements : "customer_id"
  sales_customers ||--o{ sales_quotes : "customer_id"
  sales_quotes ||--o{ sales_quote_lines : "quote_id"
  production_part_revisions o|--o{ sales_quote_lines : "part_revision_id"
  sales_quote_lines ||--o{ sales_quote_cost_components : "quote_line_id"
  sales_quote_lines ||--o{ sales_quote_price_tiers : "quote_line_id"
  sales_customers ||--o{ sales_orders : "customer_id"
  sales_quotes o|--o{ sales_orders : "quote_id"
  sales_orders ||--o{ sales_order_lines : "order_id"
  production_part_revisions ||--o{ sales_order_lines : "part_revision_id"
  sales_quote_lines o|--o{ sales_order_lines : "quote_line_id"
  sales_order_lines ||--o{ sales_delivery_date_changes : "order_line_id"
  sales_customers ||--o{ sales_shipments : "customer_id"
  sales_shipments ||--o{ sales_shipment_lines : "shipment_id"
  sales_order_lines ||--o{ sales_shipment_lines : "order_line_id"
  sales_shipment_lines ||--o{ sales_shipment_allocations : "shipment_line_id"
  stock_lots ||--o{ sales_shipment_allocations : "lot_id"
  sales_shipments ||--o{ sales_shipment_packages : "shipment_id"
  sales_customers ||--o{ sales_returns : "customer_id"
  sales_returns ||--o{ sales_return_lines : "return_id"
  sales_shipment_lines ||--o{ sales_return_lines : "shipment_line_id"
  stock_lots ||--o{ sales_return_lines : "lot_id"
```