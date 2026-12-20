# Clock tree, clock domains and a clock domain crossing (schematic, illustrative numbers)

![Architecture Diagram](./11_clock_domains_and_cdc.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `shape_1` | **Crystal 25 MHz** | box | - | - |
| `shape_2` | **PLL A  (x80) VCO 2.0 GHz** | box | - | - |
| `shape_3` | **Ref clock 100 MHz** | box | - | - |
| `shape_4` | **PLL B  (x4) 400 MHz** | box | - | - |
| `shape_5` | **/2** | box | - | - |
| `shape_6` | **/8** | box | - | - |
| `shape_7` | **/4** | box | - | - |
| `shape_8` | **core_clk 1000 MHz, T = 1.0 ns** | box | - | - |
| `shape_9` | **bus_clk 500 MHz, T = 2.0 ns** | box | - | - |
| `shape_10` | **periph_clk 250 MHz, T = 4.0 ns** | box | - | - |
| `shape_11` | **io_clk 400 MHz, T = 2.5 ns** | box | - | - |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| **Crystal 25 MHz** (`shape_1`) | **PLL A  (x80) VCO 2.0 GHz** (`shape_2`) | - | solid | orthogonal |
| **Ref clock 100 MHz** (`shape_3`) | **PLL B  (x4) 400 MHz** (`shape_4`) | - | solid | orthogonal |
| **PLL A  (x80) VCO 2.0 GHz** (`shape_2`) | **/2** (`shape_5`) | - | solid | orthogonal |
| **/2** (`shape_5`) | **core_clk 1000 MHz, T = 1.0 ns** (`shape_8`) | - | solid | orthogonal |
| **PLL A  (x80) VCO 2.0 GHz** (`shape_2`) | **/8** (`shape_6`) | - | solid | orthogonal |
| **/8** (`shape_6`) | **periph_clk 250 MHz, T = 4.0 ns** (`shape_10`) | - | solid | orthogonal |
| **PLL A  (x80) VCO 2.0 GHz** (`shape_2`) | **/4** (`shape_7`) | - | solid | orthogonal |
| **/4** (`shape_7`) | **bus_clk 500 MHz, T = 2.0 ns** (`shape_9`) | - | solid | orthogonal |
| **PLL B  (x4) 400 MHz** (`shape_4`) | **io_clk 400 MHz, T = 2.5 ns** (`shape_11`) | - | solid | orthogonal |
| **core_clk 1000 MHz, T = 1.0 ns** (`shape_8`) | **periph_clk 250 MHz, T = 4.0 ns** (`shape_10`) | sync 4:1 | solid | orthogonal |
| **periph_clk 250 MHz, T = 4.0 ns** (`shape_10`) | **bus_clk 500 MHz, T = 2.0 ns** (`shape_9`) | sync 1:2 | solid | orthogonal |
| **bus_clk 500 MHz, T = 2.0 ns** (`shape_9`) | **io_clk 400 MHz, T = 2.5 ns** (`shape_11`) | async: 2-FF sync (control) async FIFO (data) | dashed | orthogonal |
