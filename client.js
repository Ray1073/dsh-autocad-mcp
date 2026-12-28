// 插件页「设置」标签里的「工作区挂载」小节。
// 只在这个插件（bundle）自己的页面里显示；别的工作区选项从 Host 的 /dsh-autocad-mcp/settings 拿。
window.__ModuleLoader__.load({
  id: 'dsh-autocad-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const BUNDLE = 'dsh-autocad-mcp'
    const ROUTE = '/dsh-autocad-mcp/settings'

    const styles = {
      box: { display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', lineHeight: 1.6 },
      title: { fontSize: '14px', fontWeight: 600, margin: 0 },
      hint: { margin: 0, opacity: 0.75 },
      row: { display: 'flex', alignItems: 'baseline', gap: '8px', cursor: 'pointer', padding: '3px 0' },
      path: { opacity: 0.55, fontSize: '12px', wordBreak: 'break-all' },
      actions: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' },
      button: {
        padding: '3px 12px',
        borderRadius: '6px',
        border: '1px solid color-mix(in srgb, currentColor 25%, transparent)',
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
        fontSize: '13px',
      },
      message: { margin: 0, opacity: 0.8, fontSize: '12px' },
      muted: { opacity: 0.6, fontSize: '12px' },
    }

    function WorkspaceSection(props) {
      const subject = props && props.subject
      const ours = Boolean(subject && subject.kind === 'bundle' && subject.pkg && subject.pkg.name === BUNDLE)

      const [data, setData] = React.useState(null)
      const [picked, setPicked] = React.useState([])
      const [message, setMessage] = React.useState('')
      const [busy, setBusy] = React.useState(false)

      const load = React.useCallback(() => {
        fetch(ROUTE, { cache: 'no-store', credentials: 'same-origin' })
          .then((r) => r.json())
          .then((d) => {
            if (!d || d.ok !== true) throw new Error((d && d.error) || '读取失败')
            setData(d)
            setPicked(Array.isArray(d.overrideRoots) ? d.overrideRoots.slice() : (d.effectiveRoots || d.defaultRoots || []).slice())
            setMessage('')
          })
          .catch((e) => setMessage('读取设置失败：' + (e && e.message ? e.message : String(e))))
      }, [])

      React.useEffect(() => {
        if (ours) load()
      }, [ours, load])

      if (!ours) return null

      const workspaces = (data && Array.isArray(data.workspaces)) ? data.workspaces : []
      const defaultText = (data && Array.isArray(data.defaultRoots)) ? data.defaultRoots.join('、') : ''

      const toggle = (p) => {
        setPicked((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : prev.concat([p])))
      }

      const submit = (payload) => {
        setBusy(true)
        setMessage('')
        fetch(ROUTE, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        })
          .then((r) => r.json())
          .then((d) => {
            if (!d || d.ok !== true) throw new Error((d && d.error) || '保存失败')
            setMessage('已保存。正在生效，稍后自动刷新…')
            setTimeout(load, 1800)
          })
          .catch((e) => setMessage('保存失败：' + (e && e.message ? e.message : String(e))))
          .then(() => setBusy(false))
      }

      return h('div', { style: styles.box, 'data-dsh-autocad-settings': '1' },
        h('h4', { style: styles.title }, '工作区挂载'),
        h('p', { style: styles.hint }, '勾选哪些工作区要加载 AutoCAD 工具定义。没勾的工作区（和其它地方）看不到这些工具，也不占它们的上下文。保存后马上生效。'),
        data === null ? h('p', { style: styles.muted }, '正在读取…') : null,
        data !== null && workspaces.length === 0 ? h('p', { style: styles.muted }, '没找到工作区。') : null,
        workspaces.map((w) => h('label', { key: w.id || w.path, style: styles.row },
          h('input', {
            type: 'checkbox',
            checked: picked.includes(w.path),
            onChange: () => toggle(w.path),
            disabled: busy,
          }),
          h('span', null, w.title || w.path),
          h('span', { style: styles.path }, w.path),
        )),
        h('div', { style: styles.actions },
          h('button', { type: 'button', style: styles.button, disabled: busy, onClick: () => submit({ workspaceRoots: picked }) }, '保存'),
          h('button', { type: 'button', style: styles.button, disabled: busy, onClick: () => submit({ reset: true }) }, '恢复默认'),
          h('span', { style: styles.muted }, '默认：' + defaultText),
        ),
        message ? h('p', { style: styles.message }, message) : null,
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('plugins.bundle.settings', () => ctx.slots.register(
          { name: 'plugins.bundle.settings', id: 'autocad-mcp-workspaces', order: 20, label: '工作区挂载' },
          WorkspaceSection,
        ))
      },
    }
  },
})
