# Plant floor to cloud

![Architecture Diagram](./02_plant_to_cloud.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `sensor` | **Vibration sensor** | box | Line 1 | - |
| `plc` | **PLC** | box | Line 1 | - |
| `gateway` | **Edge gateway** | box | Plant floor | software: Ignition Edge |
| `broker` | **MQTT broker** | box | Cloud platform | - |
| `historian` | **Historian** | database | Cloud platform | - |
| `dashboard` | **OEE dashboard** | box | Cloud platform | - |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| **Vibration sensor** (`sensor`) | **PLC** (`plc`) | 4-20 mA | solid | orthogonal |
| **PLC** (`plc`) | **Edge gateway** (`gateway`) | OPC UA | solid | orthogonal |
| **Edge gateway** (`gateway`) | **MQTT broker** (`broker`) | Sparkplug B | solid | orthogonal |
| **MQTT broker** (`broker`) | **Historian** (`historian`) | - | solid | orthogonal |
| **MQTT broker** (`broker`) | **OEE dashboard** (`dashboard`) | - | dotted | orthogonal |
