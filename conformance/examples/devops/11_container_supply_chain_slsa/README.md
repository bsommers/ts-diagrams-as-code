# Container image supply chain: source to admission, with SLSA build levels

![Architecture Diagram](./11_container_supply_chain_slsa.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `shape_1` | ****1 Source** git commit (signed)** | box | - | - |
| `shape_2` | ****2 Build** hermetic, ephemeral builder** | box | - | - |
| `shape_3` | ****Image** sha256 digest** | box | - | - |
| `shape_4` | ****4 Sign + attest** cosign keyless** | box | - | - |
| `shape_5` | ****5 Registry** image + signature + attestations** | box | - | - |
| `shape_6` | ****3a SBOM** SPDX / CycloneDX** | box | - | - |
| `shape_7` | ****3b Provenance** in-toto, SLSA predicate** | box | - | - |
| `shape_8` | **Identity OIDC -> Fulcio cert** | box | - | - |
| `shape_9` | **Transparency log Rekor** | box | - | - |
| `shape_10` | ****6 Admission policy** verify signature, provenance >= L3, SBOM present, no critical CVE** | box | - | - |
| `shape_11` | ****7 Deploy** run by digest only** | box | - | - |
| `shape_12` | **Rejected Pod not created** | box | - | - |
| `shape_14` | ****L1  provenance exists** Provenance says who built what from which source (stage 3b). Unsigned, so it helps visibility, not trust.** | box | - | - |
| `shape_15` | ****L2  signed, hosted build** A hosted platform signs the provenance (stage 4) and the signature is logged. Edits after the build are detectable.** | box | - | - |
| `shape_16` | ****L3  hardened build** Isolated, ephemeral builder; signing keys not reachable by build steps (stage 2). Provenance cannot be forged. Admission requires L3 (6).** | box | - | - |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| ****1 Source** git commit (signed)** (`shape_1`) | ****2 Build** hermetic, ephemeral builder** (`shape_2`) | commit sha | solid | orthogonal |
| ****2 Build** hermetic, ephemeral builder** (`shape_2`) | ****Image** sha256 digest** (`shape_3`) | push | solid | orthogonal |
| ****Image** sha256 digest** (`shape_3`) | ****4 Sign + attest** cosign keyless** (`shape_4`) | digest | solid | orthogonal |
| ****4 Sign + attest** cosign keyless** (`shape_4`) | ****5 Registry** image + signature + attestations** (`shape_5`) | signature + attestations | solid | orthogonal |
| ****2 Build** hermetic, ephemeral builder** (`shape_2`) | ****3a SBOM** SPDX / CycloneDX** (`shape_6`) | - | solid | orthogonal |
| ****2 Build** hermetic, ephemeral builder** (`shape_2`) | ****3b Provenance** in-toto, SLSA predicate** (`shape_7`) | - | solid | orthogonal |
| ****3a SBOM** SPDX / CycloneDX** (`shape_6`) | ****4 Sign + attest** cosign keyless** (`shape_4`) | - | solid | orthogonal |
| ****3b Provenance** in-toto, SLSA predicate** (`shape_7`) | ****4 Sign + attest** cosign keyless** (`shape_4`) | - | solid | orthogonal |
| **Identity OIDC -> Fulcio cert** (`shape_8`) | ****4 Sign + attest** cosign keyless** (`shape_4`) | short-lived cert | dashed | orthogonal |
| ****4 Sign + attest** cosign keyless** (`shape_4`) | **Transparency log Rekor** (`shape_9`) | log entry | dashed | orthogonal |
| ****5 Registry** image + signature + attestations** (`shape_5`) | ****6 Admission policy** verify signature, provenance >= L3, SBOM present, no critical CVE** (`shape_10`) | pull + verify | solid | orthogonal |
| ****6 Admission policy** verify signature, provenance >= L3, SBOM present, no critical CVE** (`shape_10`) | ****7 Deploy** run by digest only** (`shape_11`) | pass | solid | orthogonal |
| ****6 Admission policy** verify signature, provenance >= L3, SBOM present, no critical CVE** (`shape_10`) | **Rejected Pod not created** (`shape_12`) | fail | dashed | orthogonal |
