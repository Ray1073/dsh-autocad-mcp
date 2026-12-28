> ⚠️ **测试中，稳定性未知。** 这是第一版，只适合拿来试；别拿正式图纸 / 重要数据用。

# AutoCAD 制图

把 AutoCAD MCP（autocad-mcp 3.2.0）接进选定的 DSH 工作区。

- 在选定工作区（默认 = 插件目录的上一级）或它下面的目录里工作的会话，会在自己的作用域里挂上 MCP 客户端，露出 8 组工具：`mcp__autocad__drawing`、`entity`、`layer`、`block`、`annotation`、`pid`、`view`、`system`。
- 没选中的工作区不挂载，所以看不到这些工具、也不占它们的上下文。
- 一个会话一个独立的 MCP 进程；会话关掉 / agent 换了就自动卸掉。
- 要挂载哪些工作区，在 **插件页 → 这个插件 → 设置 → 工作区挂载** 里勾。

安装步骤看 [INSTALL.md](INSTALL.md)。

## 路径都不写死

插件跟着目录走就行。`index.js` 用自己所在的位置（`import.meta.url`）算默认值，`cordis.patch.yml` 里没有机器绝对路径：

| 东西 | 默认怎么找 |
|---|---|
| 工作区 | 插件目录的上一级 |
| `autocad-mcp-main`、`.venv-cad` | 插件目录里 |
| Python | `.venv-cad\Scripts\python.exe` |
| 启动壳 | 插件目录里的 `cad_server_entry.py` |
| 日志 | `_check\dsh-cad-plugin.log` |

要换位置，在 `cordis.patch.yml` 的 config 里覆盖 `workspaceRoots`、`mcp.command`、`mcp.args` 或 `logFile` 就行；工作区也能从插件页的设置里勾。

## 怎么用

1. 先在 AutoCAD 里打开一张图纸（MCP 走真实 AutoCAD，默认后端 `file_ipc`，不会悄悄换成无图的 ezdxf）。
2. 在本工作区开一个会话，等大约 1 秒，工具就会挂上；让 agent 调 `mcp__autocad__system`（`operation: "status"`）看后端对不对，再干活。
3. 新开的 AutoCAD 窗口第一次用，要先起 worker：`system` 的 `operation: "worker"` + `data: {"action":"prepare","drawing":"图的绝对路径"}`，拿到 `C:\temp\pcad-worker-XXXX.scr`；然后后台发它：
   `.venv-cad\Scripts\python.exe _check\cad_post_worker_bootstrap.py C:\temp\pcad-worker-XXXX.scr`
   （走它自带的 PostMessage，不抢前台）。心跳出来后 status 里 worker 是 idle 就成了。
4. 常用：`mcp__autocad__drawing`（info、save、open…）、`mcp__autocad__entity`（create_line 等）、`mcp__autocad__layer`、`mcp__autocad__view`（get_screenshot）。

## 注意

- **危险操作**：`drawing.create` 会清空当前图；`system.execute_lisp` 能跑任意 AutoLISP。先读后写，只拿副本试。
- 工具注册带 `mcp__autocad__` 前缀，只在选中的工作区会话里存在；不是全局挂载。
- 工具定义按「打开会话时挂上、关会话卸掉」来管理；已归档的会话如果还在跑，仍会按工作目录判定。
- `system.status` 的 `native_qualification: different_build` 是上游只认证过 LT 2027 的意思，别当正式放行；只拿副本试。

## 底下是什么

- `index.js`：会话插件。每秒扫一眼 `ctx.agents.list()`，对工作目录在目标目录的 agent 调 `agent.ctx.plugin(mcp-client, 配置)`；离开就卸。还带一个 `/dsh-autocad-mcp/settings` 小接口给设置页用。
- `client.js`：插件页「设置」里的「工作区挂载」小节（`plugins.bundle.settings`）。
- `cordis.patch.yml`：一行 Host 插件 + 非路径配置（serverName、后端、超时…）。
- `cad_server_entry.py`：启动壳，在 `mcp.run` 前先导入全部模块——Windows 上「有线程阻塞等 stdin 时导入 numpy C 扩展会卡死」，不预加载就会第一次调工具挂住。
- `skills\autocad-mcp\SKILL.md`：随插件带的使用说明（skill）。`index.js` 在挂 MCP 客户端的同一个 agent 作用域里 `ctx.skills.register(...)` 它，跟客户端一起挂、一起卸——没挂上的工区连这份 skill 都看不到。agent 可以从 skill 目录里加载它看「怎么用」。
- `.venv-cad`：本插件专用 Python 环境；`autocad-mcp-main`：上游源码（可编辑安装，所以它找得到 `lisp-code`）。
- `_check\`：冒烟/诊断脚本、日志、测试图和截图。`总结.md`：开发记录（这两个是本机的，没进仓库）。

## 排查

- 插件日志：`_check\dsh-cad-plugin.log`（记每个会话是否本工作区、挂上/卸下）。
- 手动冒烟脚本在 `_check\`。
- 想停：在 插件页 里停用/卸载 `dsh-autocad-mcp`。

## 许可

Copyright (C) 2026 Ray1073

本仓库按 **GPL-3.0-only** 发布，全文见 [LICENSE](LICENSE)。
随仓库分发的第三方源码（autocad-mcp 3.2.0，MIT）及其它依赖的许可声明见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
