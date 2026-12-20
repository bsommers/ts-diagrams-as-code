# Data mesh and an SCD Type 2 dimension (schematic, illustrative data)

![Architecture Diagram](./11_data_mesh_scd2.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `shape_2` | **Operational sources** | box | Domain data products (contract + SLA each) | - |
| `shape_3` | ****Orders** (Sales) fact_orders owner: Sales team** | box | Domain data products (contract + SLA each) | - |
| `shape_4` | ****Payments** (Finance) fact_payments owner: Finance team** | box | Domain data products (contract + SLA each) | - |
| `shape_5` | ****Customers** (CRM) dim_customer, SCD Type 2 owner: CRM team** | box | Domain data products (contract + SLA each) | - |
| `shape_7` | **Ingest CDC + streams** | box | Self-serve platform | - |
| `shape_8` | **Lakehouse storage Iceberg tables** | box | Self-serve platform | - |
| `shape_9` | **Catalog + lineage search, owners** | box | Self-serve platform | - |
| `shape_10` | **Compute SQL + Spark** | box | Self-serve platform | - |
| `shape_12` | **PII masking + retention** | box | Federated governance (policy as code) | - |
| `shape_13` | **Schema contracts + quality checks** | box | Federated governance (policy as code) | - |
| `shape_14` | **Access control (per product)** | box | Federated governance (policy as code) | - |
| `shape_15` | **Interoperability standards** | box | Federated governance (policy as code) | - |
| `shape_16` | **BI dashboards** | box | - | - |
| `shape_17` | **ML features** | box | - | - |
| `shape_18` | **Data apps** | box | - | - |
| `shape_20` | **customer_sk** | box | - | - |
| `shape_21` | **customer_id** | box | - | - |
| `shape_22` | **tier** | box | - | - |
| `shape_23` | **valid_from** | box | - | - |
| `shape_24` | **valid_to** | box | - | - |
| `shape_25` | **is_current** | box | - | - |
| `shape_26` | **1** | box | - | - |
| `shape_27` | **C-1001** | box | - | - |
| `shape_28` | **Silver** | box | - | - |
| `shape_29` | **2023-01-15** | box | - | - |
| `shape_30` | **2024-03-01** | box | - | - |
| `shape_31` | **false** | box | - | - |
| `shape_32` | **2** | box | - | - |
| `shape_33` | **C-1001** | box | - | - |
| `shape_34` | **Gold** | box | - | - |
| `shape_35` | **2024-03-01** | box | - | - |
| `shape_36` | **2025-06-10** | box | - | - |
| `shape_37` | **false** | box | - | - |
| `shape_38` | **3** | box | - | - |
| `shape_39` | **C-1001** | box | - | - |
| `shape_40` | **Platinum** | box | - | - |
| `shape_41` | **2025-06-10** | box | - | - |
| `shape_42` | **9999-12-31** | box | - | - |
| `shape_43` | **true** | box | - | - |
| `shape_44` | **4** | box | - | - |
| `shape_45` | **C-1002** | box | - | - |
| `shape_46` | **Silver** | box | - | - |
| `shape_47` | **2024-02-20** | box | - | - |
| `shape_48` | **9999-12-31** | box | - | - |
| `shape_49` | **true** | box | - | - |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| **Operational sources** (`shape_2`) | ****Orders** (Sales) fact_orders owner: Sales team** (`shape_3`) | CDC / events | solid | orthogonal |
| ****Orders** (Sales) fact_orders owner: Sales team** (`shape_3`) | **Lakehouse storage Iceberg tables** (`shape_8`) | - | solid | orthogonal |
| ****Payments** (Finance) fact_payments owner: Finance team** (`shape_4`) | **Lakehouse storage Iceberg tables** (`shape_8`) | - | solid | orthogonal |
| ****Customers** (CRM) dim_customer, SCD Type 2 owner: CRM team** (`shape_5`) | **Lakehouse storage Iceberg tables** (`shape_8`) | - | solid | orthogonal |
| **Ingest CDC + streams** (`shape_7`) | **Lakehouse storage Iceberg tables** (`shape_8`) | - | solid | orthogonal |
| **Lakehouse storage Iceberg tables** (`shape_8`) | **Catalog + lineage search, owners** (`shape_9`) | - | solid | orthogonal |
| **Catalog + lineage search, owners** (`shape_9`) | **Compute SQL + Spark** (`shape_10`) | - | solid | orthogonal |
| **Compute SQL + Spark** (`shape_10`) | **BI dashboards** (`shape_16`) | - | solid | orthogonal |
