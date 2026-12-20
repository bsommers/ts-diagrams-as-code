# Web request path

![Architecture Diagram](./01_web_request_path.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `user` | **Browser** | box | - | - |
| `cdn` | **CDN edge** | box | - | - |
| `lb` | **Load balancer** | box | - | - |
| `api` | **API service** | box | - | - |
| `cache` | **Cache** | cylinder | - | - |
| `db` | **Orders DB** | database | - | engine: PostgreSQL 16, replicas: 2 |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| **Browser** (`user`) | **CDN edge** (`cdn`) | HTTPS | solid | orthogonal |
| **CDN edge** (`cdn`) | **Load balancer** (`lb`) | cache miss | solid | orthogonal |
| **Load balancer** (`lb`) | **API service** (`api`) | - | solid | orthogonal |
| **API service** (`api`) | **Cache** (`cache`) | GET | dashed | orthogonal |
| **API service** (`api`) | **Orders DB** (`db`) | SQL | solid | orthogonal |
