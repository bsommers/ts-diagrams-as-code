# Release gate

![Architecture Diagram](./03_release_gate.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `commit` | **Commit** | box | - | - |
| `tests` | **Tests pass?** | diamond | - | - |
| `stage` | **Deploy to staging** | box | - | - |
| `fix` | **Fix and retry** | box | - | - |
| `prod` | **Production** | cloud | - | - |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| **Commit** (`commit`) | **Tests pass?** (`tests`) | - | solid | orthogonal |
| **Tests pass?** (`tests`) | **Deploy to staging** (`stage`) | yes | solid | orthogonal |
| **Tests pass?** (`tests`) | **Fix and retry** (`fix`) | no | dashed | orthogonal |
| **Fix and retry** (`fix`) | **Commit** (`commit`) | - | dashed | curve |
| **Deploy to staging** (`stage`) | **Production** (`prod`) | approve | solid | orthogonal |
