// dsh-autocad-mcp — 只对「专业软件」工作区的会话，按 agent 作用域挂载 AutoCAD MCP 客户端。
//
// 做法照 dsh-fish-memory：在属于目标工作区的 agent.ctx 上挂插件，注册的工具只对该 agent
// 可见；agent 换了、会话不在了、或者不在本工作区，就把它卸掉。别的 agent 从来没挂过，
// 看不到这些工具定义，也就不占它们的上下文。
import { appendFileSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-autocad-mcp-session'
export const inject = ['agents', 'loader', 'std:timer']

// 不把机器的绝对路径写死：都从插件自己所在的位置（import.meta.url）推出来。
//   HERE                 插件目录，例如 <某个工作区>\dsh-autocad-mcp
//   CAD_DIR              = HERE（.venv-cad、autocad-mcp-main 都在插件目录里）
//   WORKSPACE_DEFAULT    HERE 的上一级 = 插件所在的工作区
const HERE = path.dirname(realpathSync(fileURLToPath(import.meta.url)))
const CAD_DIR = HERE
const WORKSPACE_DEFAULT = path.resolve(HERE, '..')
const LAUNCHER = path.join(HERE, 'cad_server_entry.py')
const DEFAULT_LOG = path.join(CAD_DIR, '_check', 'dsh-cad-plugin.log')
const SKILL_NAME = 'autocad-mcp'
const SKILL_FILE = path.join(HERE, 'skills', 'autocad-mcp', 'SKILL.md')
const SKILL_DESC = '在 AutoCAD 里用 mcp__autocad__* 工具画图/改图：先确认 backend 和 worker 就绪（第一次要 worker prepare + 发引导脚本），再调 drawing/entity/layer/annotation 等；只拿副本试。'
let SKILL_TEXT = ''
try { SKILL_TEXT = readFileSync(SKILL_FILE, 'utf8') } catch {}

function normDir(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    return path.resolve(value).replace(/[\\/]+$/, '').toLowerCase()
  } catch {
    return ''
  }
}

function errText(error) {
  return error && error.message ? error.message : String(error)
}

export function apply(ctx, config) {
  const cfg = config ?? {}
  const rawRoots = typeof cfg.workspaceRoots === 'string'
    ? [cfg.workspaceRoots]
    : Array.isArray(cfg.workspaceRoots) ? cfg.workspaceRoots : []
  const givenRoots = rawRoots.filter((x) => typeof x === 'string' && x.trim())
  const roots = (givenRoots.length ? givenRoots : [WORKSPACE_DEFAULT]).map(normDir).filter(Boolean)
  const givenMcp = cfg.mcp
  const logFile = typeof cfg.logFile === 'string' && cfg.logFile ? cfg.logFile : DEFAULT_LOG
  const pollMs = typeof cfg.pollMs === 'number' && cfg.pollMs >= 200 ? cfg.pollMs : 1000

  function log(line) {
    try {
      const text = new Date().toISOString() + ' ' + line
      if (logFile) appendFileSync(logFile, text + '\n')
      console.log('[dsh-autocad-mcp] ' + line)
    } catch {}
  }

  if (roots.length === 0) {
    log('没有可用的工作区目录，不挂载')
    return
  }
  if (!givenMcp || givenMcp.transport !== 'stdio' || !givenMcp.serverName) {
    log('mcp 配置缺失（要 stdio + serverName），不挂载')
    return
  }
  // 路径类字段没给就用相对插件位置的默认值；给了就以配置为准。
  const mcpConfig = {
    ...givenMcp,
    command: givenMcp.command || path.join(CAD_DIR, '.venv-cad', 'Scripts', 'python.exe'),
    args: Array.isArray(givenMcp.args) && givenMcp.args.length ? givenMcp.args : ['-u', LAUNCHER],
  }

  // ---------- 插件页「设置」标签里的「工作区挂载」小节用的小接口 ----------
  // 页面 GET 这里看候选工作区和当前选择；POST 用 configEditor 把选择写回插件配置。
  const SETTINGS_ROUTE = '/dsh-autocad-mcp/settings'
  const effectiveRoots = givenRoots.length ? givenRoots : [WORKSPACE_DEFAULT]

  function workspacesForPicker() {
    try {
      const reg = ctx.get('workspaceRegistry')
      if (!reg || typeof reg.list !== 'function') return []
      const out = []
      for (const w of reg.list() || []) {
        let dir = ''
        try { dir = reg.environments.mainDirectory(w.defaultEnvironmentId) } catch {}
        if (dir) out.push({ id: String(w.id), title: String(w.title || ''), path: dir })
      }
      return out
    } catch (error) {
      log('读工作区列表失败：' + errText(error))
      return []
    }
  }

  function sendJson(res, status, body) {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }

  function readRequestBody(req) {
    return new Promise((resolve, reject) => {
      let text = ''
      req.on('data', (chunk) => {
        text += chunk
        if (text.length > 200000) reject(new Error('请求太大'))
      })
      req.on('end', () => {
        try { resolve(text ? JSON.parse(text) : {}) } catch { reject(new Error('JSON 解析失败')) }
      })
      req.on('error', reject)
    })
  }

  async function handleSettingsRequest(req, res) {
    try {
      const method = String((req && req.method) || 'GET').toUpperCase()
      if (method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          defaultRoots: [WORKSPACE_DEFAULT],
          overrideRoots: givenRoots.length ? givenRoots : null,
          effectiveRoots,
          workspaces: workspacesForPicker(),
        })
        return
      }
      if (method !== 'POST') { sendJson(res, 405, { ok: false, error: '只支持 GET/POST' }); return }
      const ctype = String((req.headers && req.headers['content-type']) || '').toLowerCase()
      if (!ctype.includes('application/json')) { sendJson(res, 415, { ok: false, error: '要 application/json' }); return }
      const site = req.headers && req.headers['sec-fetch-site']
      if (site && site !== 'same-origin' && site !== 'none') { sendJson(res, 403, { ok: false, error: '只接受同源请求' }); return }
      const body = await readRequestBody(req)
      const reset = body && body.reset === true
      let nextRoots = null
      if (!reset) {
        if (!body || !Array.isArray(body.workspaceRoots)) {
          sendJson(res, 400, { ok: false, error: 'workspaceRoots 要是路径数组' })
          return
        }
        nextRoots = [...new Set(body.workspaceRoots.filter((x) => typeof x === 'string' && x.trim()))]
      }
      const entry = ctx.fiber && ctx.fiber.entry
      const editor = ctx.get('configEditor')
      if (!entry || !editor) { sendJson(res, 500, { ok: false, error: '当前 profile 没有配置编辑器，存不了' }); return }
      await editor.edit(entry, (current) => {
        const next = { ...(current || {}) }
        if (reset) delete next.workspaceRoots
        else next.workspaceRoots = nextRoots
        return next
      })
      log(reset ? '设置：工作区挂载恢复默认' : '设置：工作区挂载 = ' + nextRoots.join(' | '))
      sendJson(res, 200, { ok: true, reset: reset === true, workspaceRoots: nextRoots })
    } catch (error) {
      log('设置接口出错：' + errText(error))
      try { sendJson(res, 500, { ok: false, error: errText(error) }) } catch {}
    }
  }

  const states = new Map() // 会话 id -> { agent, state, fiber, error }
  const seen = new Set()
  let stopped = false

  const modulePromise = Promise.resolve()
    .then(() => ctx.loader.import('@deepseek-ai/dsh-mcp-client'))
    .then((mod) => {
      if (!mod || typeof mod.apply !== 'function') throw new Error('@deepseek-ai/dsh-mcp-client 没有 apply')
      return mod
    })
  modulePromise.catch((error) => log('加载 mcp-client 模块失败：' + errText(error)))

  function sessionIdOf(agent) {
    try {
      const s = agent && agent.session
      if (!s) return ''
      for (const key of ['id', 'sessionId']) {
        const v = s[key]
        if (typeof v === 'string' && v) return v
      }
    } catch {}
    return ''
  }

  function isSubagent(agent) {
    try {
      const h = agent && agent.session && agent.session.header
      if (!h) return false
      if (h.origin === 'subagent') return true
      if (typeof h.delegationDepth === 'number' && h.delegationDepth > 0) return true
    } catch {}
    return false
  }

  function cwdOf(agent) {
    try {
      const wd = ctx.get('workingDirectory')
      if (wd && typeof wd.get === 'function') {
        const c = wd.get(agent.session)
        if (typeof c === 'string' && c) return c
      }
    } catch {}
    try {
      return (agent && agent.session && agent.session.header && agent.session.header.cwd) || ''
    } catch {
      return ''
    }
  }

  function eligible(agent) {
    if (isSubagent(agent)) return false
    const cwd = normDir(cwdOf(agent))
    if (!cwd) return false
    for (const root of roots) {
      if (cwd === root || cwd.startsWith(root + path.sep)) return true
    }
    return false
  }

  function dropState(sid, reason) {
    const st = states.get(sid)
    if (!st) return
    states.delete(sid)
    st.removed = true
    const fiber = st.fiber
    const skillFiber = st.skillFiber
    st.fiber = null
    st.skillFiber = null
    log('卸下 ' + sid + '（' + reason + '）')
    if (fiber) {
      try {
        Promise.resolve(fiber.dispose()).catch((error) => log('卸载出错 ' + sid + '：' + errText(error)))
      } catch (error) {
        log('卸载出错 ' + sid + '：' + errText(error))
      }
    }
    if (skillFiber) {
      try {
        Promise.resolve(skillFiber.dispose()).catch((error) => log('卸 skill 出错 ' + sid + '：' + errText(error)))
      } catch (error) {
        log('卸 skill 出错 ' + sid + '：' + errText(error))
      }
    }
  }

  function mountFor(agent, sid) {
    const st = { agent, sid, state: 'starting', fiber: null, error: null }
    states.set(sid, st)
    modulePromise.then((mod) => {
      if (stopped || st.removed || states.get(sid) !== st) return
      let fiber
      try {
        fiber = agent.ctx.plugin(mod, structuredClone(mcpConfig))
      } catch (error) {
        st.state = 'failed'
        st.error = errText(error)
        log('挂载失败 ' + sid + '：' + st.error)
        return
      }
      st.fiber = fiber
      // 随插件带的 skill：只在挂了这个 MCP 的 agent 作用域里注册，跟客户端一起挂、一起卸。
      if (SKILL_TEXT) {
        try {
          st.skillFiber = agent.ctx.inject(['skills'], (skillCtx) => {
            skillCtx.effect(() => skillCtx.skills.register({
              name: SKILL_NAME,
              description: SKILL_DESC,
              source: 'runtime',
              provider: 'dsh-autocad-mcp',
              content: SKILL_TEXT,
              resourceBase: { kind: 'directory', path: HERE },
            }))
          })
        } catch (error) {
          log('skill 挂不上 ' + sid + '：' + errText(error))
        }
      }
      let awaiting
      try {
        awaiting = typeof fiber.await === 'function' ? fiber.await() : Promise.resolve()
      } catch (error) {
        awaiting = Promise.reject(error)
      }
      Promise.resolve(awaiting)
        .then(() => {
          if (st.removed || states.get(sid) !== st) return
          st.state = 'ready'
          log('已挂上 ' + sid + '（agent.ctx 作用域，mcp__' + mcpConfig.serverName + '__*）')
        })
        .catch((error) => {
          st.state = 'failed'
          st.error = errText(error)
          log('激活失败 ' + sid + '：' + st.error)
        })
    }).catch((error) => {
      st.state = 'failed'
      st.error = errText(error)
      log('挂载失败 ' + sid + '：' + st.error)
    })
  }

  function sync() {
    if (stopped) return
    let list = []
    try {
      list = ctx.agents.list() || []
    } catch (error) {
      return
    }
    const alive = new Set()
    for (const agent of list) {
      const sid = sessionIdOf(agent)
      if (!sid) continue
      alive.add(sid)
      const ok = eligible(agent)
      if (!seen.has(sid)) {
        seen.add(sid)
        log('见到会话 ' + sid + ' cwd=' + (cwdOf(agent) || '?') + ' 子代理=' + isSubagent(agent) + ' 本工作区=' + ok)
      }
      const st = states.get(sid)
      if (st && st.agent !== agent) dropState(sid, 'agent 实例换了')
      if (!ok) {
        if (states.has(sid)) dropState(sid, '不在本工作区')
        continue
      }
      if (!states.has(sid)) mountFor(agent, sid)
    }
    for (const sid of [...states.keys()]) {
      if (!alive.has(sid)) dropState(sid, '会话不在了')
    }
  }

  try {
    ctx.on('agent/created', (payload) => {
      if (payload && payload.agent) sync()
    })
  } catch (error) {
    log('监听 agent/created 失败：' + errText(error))
  }

  try {
    ctx.effect(() => ctx.interval(sync, pollMs))
  } catch (error) {
    log('定时器挂不上：' + errText(error))
  }

  ctx.effect(() => () => {
    stopped = true
    for (const sid of [...states.keys()]) dropState(sid, '插件卸载')
  })

  try {
    if (typeof ctx.inject === 'function') {
      ctx.inject(['webServer'], (child) => {
        child.effect(() => child.webServer.register({
          kind: 'exact',
          path: SETTINGS_ROUTE,
          handler: handleSettingsRequest,
        }))
      })
    }
  } catch (error) {
    log('设置接口挂不上：' + errText(error))
  }

  log('已启动：' + roots.length + ' 个目标目录，serverName=' + mcpConfig.serverName)
  sync()
}
