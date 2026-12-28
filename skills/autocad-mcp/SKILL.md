# AutoCAD MCP 使用说明

对话里出现 `mcp__autocad__*` 工具，说明这个会话被挂载了 AutoCAD MCP（只对选中的工作区）。
它驱动的是**本机正在运行的 AutoCAD**。

## 开工前必须确认

1. AutoCAD 已打开，并且打开了一张 `.dwg` 图纸。
2. 调 `mcp__autocad__system`：`{"operation": "status"}`。
   - 成功：`backend: "file_ipc"`、`worker.state: "idle"`。
   - 报 `no AutoCAD window found` → 先开 AutoCAD、开图。
   - 报 `WORKER_NOT_RUNNING` / `WORKER_NOT_READY` → 做下面的「第一次起 worker」。
3. 第一次起 worker（每开一次 AutoCAD、换图、或者空闲超时后，都要重来）：
   a. 调 `mcp__autocad__system`：
      `{"operation": "worker", "data": {"action": "prepare", "drawing": "<图纸的绝对路径>"}}`
      会返回 `script`（一般是 `C:\temp\pcad-worker-XXXX.scr`）。
   b. 把这个脚本发进 AutoCAD，二选一：
      - **后台发（推荐）**：在本插件目录下执行
        `.venv-cad\Scripts\python.exe _check\cad_post_worker_bootstrap.py <script 路径>`
      - 或在 AutoCAD 命令行敲 `_.SCRIPT`，选中那个 `.scr` 文件。
      **不要**用 CUA 的 typeText / 键盘模拟去敲：会打残命令（变成别的命令）。
   c. 再调 `status`，看到 worker `state: "idle"` 才能开始画。
4. 若报 `WORKER_EXISTING_INTENT_RECONCILE_REQUIRED`：旧 worker 的 lock 没清。
   先 `{"operation": "worker", "data": {"action": "observe"}}` 看一眼；确认 `pending: null`、
   心跳很旧、旧 AutoCAD 已不在后，把 `C:\temp\pcad-worker.lock.json` 改名留档（如 `.stale.bak`），
   再回到第 3 步重新 prepare。旧 AutoCAD 还开着或有 pending 请求时别这么干。

## 工具速查

全部用 `operation` 选动作，附加字段放 `data`。完整参数看每个工具的 schema。

- `mcp__autocad__drawing`：`info`（实体数、图层）、`save`、`get_variables`（`data: {"names": ["DWGNAME", "CTAB", "DBMOD"]}`）、`open`、`create`（**清空当前图**）…
- `mcp__autocad__layer`：`list`、`create`（`data: {"name": "...", "color": 4}`）、`set_properties`…
- `mcp__autocad__entity`
  - 画：`create_line`（顶层 `x1,y1,x2,y2`）、`create_circle`（`data: {"cx":0, "cy":0, "radius":50}`）、
    `create_polyline`（`points: [[x,y], ...]`）、`create_rectangle`、`create_arc`
    （`data: {"cx":0, "cy":0, "radius":30, "start_angle":210, "end_angle":330}`）
  - 读：`list`、`count`、`get`（`entity_id`）
  - 改：`move` / `copy` / `rotate` / `erase` …
  - `layer` 是顶层参数（不要放进 `data`）
- `mcp__autocad__annotation`：`create_text`（`data: {"x":-20, "y":-60, "text":"hello", "height":5}`）、标注、引线
- `mcp__autocad__block`、`mcp__autocad__pid`、`mcp__autocad__system`
- `mcp__autocad__view`：`zoom_extents`、`get_screenshot`（`data: {"screenshot_path": "D:\\...\\shot.png"}`）

## 安全与验收

- **只用副本试**。`drawing.create` 会清空当前图；`system.execute_lisp` 能跑任意 AutoLISP；
  拿不准后果的动作别调。
- 写操作一次只改一件事；改完读回来：`drawing info`、`entity list`。
- 想亲眼看：`view zoom_extents` → `view get_screenshot`。
- 要保留就 `drawing save`。
- `system.status` 里的 `native_qualification: different_build` 是正常提示（上游只认证过 LT 2027），
  别当正式放行。
