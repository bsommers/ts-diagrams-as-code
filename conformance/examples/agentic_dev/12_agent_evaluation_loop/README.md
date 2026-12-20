# Agent evaluation loop

![Architecture Diagram](./12_agent_evaluation_loop.svg)

## Bill of Materials

| Symbol / ID | Label | Kind | Group | Technical Notes / Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `shape_1` | ****Dataset** cases: input, expected outcome, rubric** | box | - | - |
| `shape_2` | ****Agent run** agent under test, tools in a sandbox** | box | - | - |
| `shape_3` | ****Trace** messages, tool calls, final output, cost** | box | - | - |
| `shape_5` | ****Code checks** schema, tests pass, forbidden calls** | box | Graders | - |
| `shape_6` | ****LLM judge** rubric score with reason per case** | box | Graders | - |
| `shape_7` | ****Human spot-check** sample, calibrates the judge** | box | Graders | - |
| `shape_8` | ****Metrics** pass rate, cost, latency, tool errors** | box | - | - |
| `shape_9` | ****Regression gate** metrics vs. baseline of last release** | box | - | - |
| `shape_10` | ****Ship** record as new baseline** | box | - | - |
| `shape_11` | ****Feedback** read failing traces, fix prompt or tools** | box | - | - |
| `shape_12` | ****Grow the dataset** add the failing cases** | box | - | - |

## Connections

| Source | Target | Protocol / Label | Style | Routing |
| :--- | :--- | :--- | :--- | :--- |
| ****Dataset** cases: input, expected outcome, rubric** (`shape_1`) | ****Agent run** agent under test, tools in a sandbox** (`shape_2`) | run | solid | orthogonal |
| ****Agent run** agent under test, tools in a sandbox** (`shape_2`) | ****Trace** messages, tool calls, final output, cost** (`shape_3`) | record | solid | orthogonal |
| ****Trace** messages, tool calls, final output, cost** (`shape_3`) | **Graders** (`group_4`) | score | solid | orthogonal |
| **Graders** (`group_4`) | ****Metrics** pass rate, cost, latency, tool errors** (`shape_8`) | scores | solid | orthogonal |
| ****Metrics** pass rate, cost, latency, tool errors** (`shape_8`) | ****Regression gate** metrics vs. baseline of last release** (`shape_9`) | compare | solid | orthogonal |
| ****Regression gate** metrics vs. baseline of last release** (`shape_9`) | ****Ship** record as new baseline** (`shape_10`) | pass | solid | orthogonal |
| ****Regression gate** metrics vs. baseline of last release** (`shape_9`) | ****Feedback** read failing traces, fix prompt or tools** (`shape_11`) | fail | solid | orthogonal |
| ****Feedback** read failing traces, fix prompt or tools** (`shape_11`) | ****Agent run** agent under test, tools in a sandbox** (`shape_2`) | new agent version | solid | orthogonal |
| ****Feedback** read failing traces, fix prompt or tools** (`shape_11`) | ****Grow the dataset** add the failing cases** (`shape_12`) | cases that failed | solid | orthogonal |
| ****Grow the dataset** add the failing cases** (`shape_12`) | ****Dataset** cases: input, expected outcome, rubric** (`shape_1`) | versioned | solid | orthogonal |
| ****Human spot-check** sample, calibrates the judge** (`shape_7`) | ****LLM judge** rubric score with reason per case** (`shape_6`) | calibrate | dashed | orthogonal |
