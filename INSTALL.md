# 安装说明（给别人测试用）

这是一个 DSH 插件：在选定工作区的会话里，把 AutoCAD MCP 的工具（`mcp__autocad__*`）挂进来。
仓库：<https://github.com/Ray1073/dsh-autocad-mcp>

它通过 `file_ipc` 连本机正在运行的 AutoCAD。**只在 Windows 上用**，要求 **DSH 0.4.0 系列**——
现在只有 0.4.0-rc.1（package.json 里 `engines.dsh` 是 `^0.4.0-rc.1`，实测就在它上面；
这个范围也收以后的 0.4.0 正式版和 0.4.x）。

> 先拿一张**副本**图试。`drawing.create` 会清空当前图，`system.execute_lisp` 能跑任意 AutoLISP；别上正式图。
> 上游的 `native_qualification` 报 `different_build`（只认证过 LT 2027），现在只是测试，不是正式放行。

## 1. 把文件夹放好

把整个 `dsh-autocad-mcp` 文件夹放成 **某个工作区目录的下一层**：

```
<你的工作区>\
  dsh-autocad-mcp\        ← 整个文件夹搬进来
    package.json
    index.js
    client.js
    ...
```

**默认只挂在「插件目录的上一级」这个工作区里**（所以上面就是 `<你的工作区>`）。
放别处也行——装好后到插件页的「设置 → 工作区挂载」里勾你要的工作区。

## 2. 自己建 Python 环境

收到的 `.venv-cad` 是我这台机器建的（里面记着本机路径），**不要直接用**，重建：

```powershell
cd <...>\dsh-autocad-mcp
Remove-Item .\.venv-cad -Recurse -Force -ErrorAction SilentlyContinue   # 收到的那份删掉

# 用 DSH 自带的 Python（或你自己的 Python 3.10+）
& "$env:USERPROFILE\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" -m venv .venv-cad

# 注意：必须 -e（可编辑安装）。普通 install 会把代码装进 site-packages，
#       它就找不到 autocad-mcp-main\lisp-code 了。
.\.venv-cad\Scripts\python.exe -m pip install -e .\autocad-mcp-main
```

会联网装依赖（mcp 1.30、ezdxf、matplotlib、Pillow、pywin32 等），等一两分钟。
验一下：

```powershell
.\.venv-cad\Scripts\python.exe -c "import autocad_mcp, autocad_mcp.config as c; print(autocad_mcp.__file__); print(c.LISP_DIR.exists())"
```

应打印 `...\autocad-mcp-main\src\autocad_mcp\__init__.py` 和 `True`。

## 3. 装进 DSH

1. 打开 DSH → 侧栏 **插件** → **添加插件** → 本地目录 → 选 `dsh-autocad-mcp`（有 `package.json` 的那层）→ 安装 → 启用。
2. 在插件页里打开 **AutoCAD 制图** → **设置** 标签 → 「工作区挂载」：勾你要挂的工作区 → **保存**。
   （默认是插件目录的上一级；勾选保存后约 1 秒会重载。）
3. 该工作区的会话里，约 1 秒后会出现 8 个工具：`mcp__autocad__drawing` / `entity` / `layer` / `block` / `annotation` / `pid` / `view` / `system`。
   没选的其它工作区看不到、也不占上下文。

## 4. 连 AutoCAD（新开的窗口要先起一次 worker）

1. 打开 AutoCAD（LT 2024+ 或完整版；实测完整版 AutoCAD 2026），打开一张**副本**图。
2. 在会话里调 `mcp__autocad__system`，`operation: "status"`。
   - 报 `no AutoCAD window found` → AutoCAD 没开 / 没开图。
   - 报 `WORKER_NOT_RUNNING...` → 调 `mcp__autocad__system`，`operation: "worker"`，
     `data: {"action":"prepare","drawing":"<副本图的绝对路径>"}`，
     会得到一个 `C:\temp\pcad-worker-XXXX.scr`。
3. 把这个脚本跑进那张图里，二选一：
   - 在 AutoCAD 命令行敲 `_.SCRIPT`，选这个 `.scr`；
   - 或让它自己后台发（不抢前台，PostMessage）：
     ```powershell
     .\.venv-cad\Scripts\python.exe .\_check\cad_post_worker_bootstrap.py C:\temp\pcad-worker-XXXX.scr
     ```
4. 再调 `system.status`：`backend: file_ipc`、worker `idle` 就成了。
5. worker 空闲 30 分钟会停；下次重开 AutoCAD / 空闲停掉后，再做一次第 2~4 步。

## 能试什么、别碰什么

- 已验过的：`system.status`、`drawing.info`、`layer.create`、`entity.create_circle` / `create_arc`、
  `annotation.create_text`、`view.zoom_extents` / `get_screenshot`、`drawing.save`。
- 其它操作（块、标注、P&ID、execute_lisp 等）没试过，当心。
- `drawing.create` 会清空当前图；`system.execute_lisp` 能跑任意 AutoLISP。
- `mcp__autocad__system` → `status` 里的 `native_qualification: different_build` 是正常提示（上游只认证过 LT 2027）。

## 出问题先看

- 插件日志：`dsh-autocad-mcp\_check\dsh-cad-plugin.log`（记每个会话是否本工作区、挂上/卸下）。
- 工具没出现：插件启用了没？「设置 → 工作区挂载」勾对没？会话的工作目录是不是在那个工作区里？
  在插件页停用再启用一下 = 重载。
- 第一次调工具卡住不回：启动壳 `cad_server_entry.py` 没有被用上（`index.js` 默认会带上它）。
  这是 Windows 上「有线程等 stdin 时导入 numpy 卡死」的规避，别删它、也别改 mcp.args 去掉它。
- `WORKER_NOT_RUNNING`：重做第 4 节。重开了 CAD 或换了图也要重做。
- `WORKER_EXISTING_INTENT_RECONCILE_REQUIRED`：上一个 worker 的 lock 还在（常见于直接关掉 AutoCAD、
  worker 没来得及正常停）。先调 `system` 的 `operation: "worker"`, `data: {"action":"observe"}` 看一眼：
  如果 `pending: null`、心跳很旧、旧 AutoCAD 进程也已经不在了，把 `C:\temp\pcad-worker.lock.json`
  改名留档（比如加 `.stale.bak` 后缀），再回到第 4 节 `worker prepare`。
  别在旧 AutoCAD 还开着、或还有 pending 请求时这么干。

## 卸载

插件页里卸载 `dsh-autocad-mcp`，然后删掉这个文件夹即可（`.venv-cad` 也可一起删）。
