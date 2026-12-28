"""CAD MCP 启动壳：在 mcp.run 之前预加载全部模块，规避 Windows 上 stdin 读线程阻塞后导入卡死的问题。

用法：python cad_server_entry.py
（不修改 autocad-mcp 上游源码；import 的是 .venv-cad 里可编辑安装的那份）

它不靠写死的绝对路径：模块从装了 autocad-mcp 的 Python 环境里 import，
所以这个文件可以跟着插件目录/仓库走。
"""
import importlib
import pkgutil
import sys
import time

_T0 = time.time()


def log(msg: str) -> None:
    print("[cad-entry %.1fs] %s" % (time.time() - _T0, msg), file=sys.stderr, flush=True)


def main() -> None:
    import autocad_mcp

    # 1) 先把所有包内模块导一遍（每个模块只在此时有机会加载 C 扩展）。
    names = sorted(
        m.name for m in pkgutil.walk_packages(autocad_mcp.__path__, prefix="autocad_mcp.")
        if not m.name.endswith(".__main__")
    )
    failed = []
    for name in names:
        try:
            importlib.import_module(name)
        except Exception as exc:  # noqa: BLE001
            failed.append((name, repr(exc)))
    log("preloaded %d modules, %d failed" % (len(names) - len(failed), len(failed)))
    for name, exc in failed:
        log("preload fail: %s -> %s" % (name, exc[:200]))

    # 2) 常用重依赖也顺手导入（有些是延迟导入的）。
    for extra in ("ezdxf", "numpy", "matplotlib", "matplotlib.pyplot", "PIL", "structlog", "win32api", "win32con"):
        try:
            importlib.import_module(extra)
        except Exception as exc:  # noqa: BLE001
            log("extra fail: %s -> %s" % (extra, exc))

    # 3) 按正常方式进入 MCP stdio 服务。
    from autocad_mcp.server import main as server_main

    server_main()


if __name__ == "__main__":
    main()
