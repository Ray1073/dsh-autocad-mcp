# 第三方声明 / Third-party notices

本仓库整体按 GPL-3.0 发布（全文见 [LICENSE](LICENSE)）。下面这些是别人的东西，归各自作者，
按各自的许可使用。

## 随仓库一起分发的源码：autocad-mcp 3.2.0

- 名称：AutoCAD MCP Server（`autocad-mcp`）
- 来源：<https://github.com/puran-water/autocad-mcp>（puran-water / Puran Water）
- 版本：3.2.0（见 `autocad-mcp-main/pyproject.toml`）；本仓库的 `autocad-mcp-main/` 是它的源码快照。
- 许可：**MIT**，全文见 [`autocad-mcp-main/LICENSE`](autocad-mcp-main/LICENSE)
  （Copyright (c) 2024 AutoCAD MCP Server Contributors）。
- MIT 要求在副本里保留上面的版权声明和许可声明；`autocad-mcp-main/LICENSE` 原样保留在它的源码目录里。
- 改动：本插件在外面加了包装层：`index.js`、`client.js`、`cad_server_entry.py`、`cordis.patch.yml`、`locale/`、`skills/`。
- 对上游客复制改了一处（2027-01-01）：`autocad-mcp-main/src/autocad_mcp/server.py` 里 8 个工具的
  `@mcp.tool(annotations=...)` 补上了 `destructiveHint`、`idempotentHint`、`openWorldHint` 三个提示
  （每个工具的四个提示都是显式 true/false；`system` 的 `readOnlyHint` 由 true 改为 false，因为它能执行
  AutoLISP、管理 worker/作业，并非只读）。这是按 M8ven 的质量建议补的；其余上游代码没动。
- `autocad-mcp-main/` 自带的 README、测试、`lisp-code/`（AutoLISP 脚本）等也一并归上游作者，
  并保留原来的 LICENSE 文件。

## 不随仓库分发的运行时依赖

`autocad-mcp` 的 Python 依赖由 pip 从 PyPI 安装（清单见 `autocad-mcp-main/pyproject.toml`）。
下面是在测试环境里读到的版本与许可（以各包自己的许可文件为准）：

| 包 | 版本（测试环境） | 许可 |
|---|---|---|
| mcp | 1.30.0 | MIT |
| ezdxf | 1.4.5 | MIT |
| matplotlib | 3.11.2 | PSF License（matplotlib 自己的许可） |
| Pillow | 13.0.0 | MIT-CMU |
| structlog | 26.1.0 | MIT OR Apache-2.0 |
| pywin32 | 312 | PSF License |
| numpy | 2.5.5 | BSD-3-Clause（另含 0BSD、MIT、Zlib、CC0-1.0 的部分） |

它们的传递依赖同样按各自的许可分发（安装时由 pip 拉取）；本仓库不包含这些依赖的代码。

## 其它说明

- “按 agent 作用域挂工具 / 只在选中的工作区里出现”的写法，参考了
  [dsh-fish-memory](https://github.com/Yuuyuko-uu/dsh-fish-memory)（作者 Yuuyuko-uu）的设计思路；
  没有复制它的代码。
- 运行环境是 DeepSeek Harness（DSH）；本仓库不包含它的代码。
- P&ID 那组工具要另外装 CAD Tools Online 的 CTO P&ID 符号库（`C:\PIDv4-CTO\`），
  不随本仓库分发；本仓库也没有放它的图块/图纸文件（上游 README 也提醒过要把它留在仓库外）。
