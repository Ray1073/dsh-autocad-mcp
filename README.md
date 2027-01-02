> ⚠️ **测试中，稳定性未知。** 这是第一版，只适合拿来试；别拿正式图纸 / 重要数据用。

# AutoCAD 制图

[![M8ven Score](https://m8ven.ai/badge/mcp/ray1073-dsh-autocad-mcp-mu6uyv?v=3c1c3856f8bdd7274b645337858b9695)](https://m8ven.ai/mcp/ray1073/dsh-autocad-mcp?s=readme)

把 AutoCAD MCP（autocad-mcp 3.2.0）接进选定的 DSH 工作区。

- 在选定工作区（默认 = 插件目录的上一级）或它下面的目录里工作的会话，会在自己的作用域里挂上 MCP 客户端，露出 8 组工具：`mcp__autocad__drawing`、`entity`、`layer`、`block`、`annotation`、`pid`、`view`、`system`。
- 没选中的工作区不挂载，所以看不到这些工具、也不占它们的上下文。
- 一个会话一个独立的 MCP 进程；会话关掉 / agent 换了就自动卸掉。
- 要挂载哪些工作区，在 **插件页 → 这个插件 → 设置 → 工作区挂载** 里勾。
- 插件不写死机器路径，整个目录搬走也能用。

安装步骤看 [INSTALL.md](INSTALL.md)。

## 测试环境

- **Windows 11 专业版** 64 位 + **DSH 0.4.0-rc.1**（目前只有这个版本；`engines.dsh` 是 `^0.4.0-rc.1`）
- **AutoCAD 2026 完整版**（走真实 AutoCAD，`file_ipc` 后端；没在 AutoCAD LT 上实测过）
- Python 3.12；上游 autocad-mcp 3.2.0

其它 Windows / AutoCAD / DSH 版本没有测过。使用前本机要装好 AutoCAD。

## 怎么用

1. 先在 AutoCAD 里打开一张图纸（**用副本**；MCP 走真实 AutoCAD，默认后端 `file_ipc`，不会悄悄换成无图的 ezdxf）。
2. 在挂了插件的工作区里开一个会话，等大约 1 秒，工具就会挂上；让 agent 调 `mcp__autocad__system`（`operation: "status"`）看后端对不对，再干活。
3. 新开的 AutoCAD 窗口第一次用，要先起 worker：调 `system`，`operation: "worker"`，`data: {"action":"prepare","drawing":"图的绝对路径"}`，会拿到一个 `C:\temp\pcad-worker-XXXX.scr`；在 AutoCAD 命令行敲 `_.SCRIPT`，选中它。心跳出来后 `status` 里 worker 是 `idle` 就成了。
4. 常用：`mcp__autocad__drawing`（info、save、open…）、`mcp__autocad__entity`（create_line 等）、`mcp__autocad__layer`、`mcp__autocad__view`（get_screenshot）。

更细的 agent 使用说明随插件带了一份 skill，叫 `autocad-mcp`。

## 注意

- **危险操作**：`drawing.create` 会清空当前图；`system.execute_lisp` 能跑任意 AutoLISP。先读后写，只拿副本试。
- 工具注册带 `mcp__autocad__` 前缀，只在选中的工作区会话里存在；不是全局挂载。
- 工具定义按「打开会话时挂上、关会话卸掉」来管理；已归档的会话如果还在跑，仍会按工作目录判定。
- `system.status` 的 `native_qualification: different_build` 是上游只认证过 LT 2027 的意思，别当正式放行；只拿副本试。
- 目前测过：工具挂载、`system.status`、建图层、画圆 / 弧 / 文字、保存、截图；其它操作（块、标注、P&ID、execute_lisp 等）没验过。

## 底下是什么

- `index.js`：会话插件。每秒扫一眼 `ctx.agents.list()`，对工作目录在目标目录的 agent 调 `agent.ctx.plugin(mcp-client, 配置)`；离开就卸。还带一个 `/dsh-autocad-mcp/settings` 小接口给设置页用。
- `client.js`：插件页「设置」里的「工作区挂载」小节（`plugins.bundle.settings`）。
- `cordis.patch.yml`：一行 Host 插件 + 非路径配置（serverName、后端、超时…）。
- `cad_server_entry.py`：启动壳，在 `mcp.run` 前先导入全部模块——Windows 上「有线程阻塞等 stdin 时导入 numpy C 扩展会卡死」，不预加载就会第一次调工具挂住。
- `skills\autocad-mcp\SKILL.md`：随插件带的使用说明（skill）。`index.js` 在挂 MCP 客户端的同一个 agent 作用域里 `ctx.skills.register(...)` 它，跟客户端一起挂、一起卸——没挂上的工区连这份 skill 都看不到。
- `.venv-cad`、`autocad-mcp-main`：插件自带的 Python 环境和上游源码（安装时按 INSTALL 重建）。

## 想停 / 卸载

在插件页停用或卸载 `dsh-autocad-mcp`。

## 许可

Copyright (C) 2026 Ray1073

本仓库按 **GPL-3.0-only** 发布，全文见 [LICENSE](LICENSE)。
随仓库分发的第三方源码（autocad-mcp 3.2.0，MIT）及其它依赖的许可声明见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 致谢

- [puran-water/autocad-mcp](https://github.com/puran-water/autocad-mcp)（MIT）的作者与贡献者：本插件封装并随仓库分发其源码 3.2.0。
- [Yuuyuko-uu/dsh-fish-memory](https://github.com/Yuuyuko-uu/dsh-fish-memory)：按 agent 作用域挂工具的设计思路参考了它。
- 完整来源、版本与改动记录见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
