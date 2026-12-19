window.__ModuleLoader__.load({
  id: 'dsh-prompt-enhancer',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    const React = require('react')
    let ReactDOM = null
    try { ReactDOM = require('react-dom') } catch (e) { ReactDOM = null }
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const BASE = '/prompt-enhancer-api'
    const STYLE_ID = 'dsh-prompt-enhancer-style'

    const CSS = [
      '.dsh-pe-wrap{display:inline-flex;align-items:center;gap:2px;min-width:0}',
      '.dsh-pe-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:8px;background:transparent;cursor:pointer;line-height:1;flex:none;transition:background .15s,transform .1s}',
      '.dsh-pe-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12))}',
      '.dsh-pe-iconbtn:active{transform:scale(.94)}',
      '.dsh-pe-iconbtn:disabled{opacity:.55;cursor:default}',
      '.dsh-pe-iconbtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary, #4f6ef7);outline-offset:1px}',
      '.dsh-pe-iconbtn[data-active="true"]{background:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4f6ef7) 10%, transparent)}',
      '.dsh-pe-iconbtn[data-active="true"]:hover{background:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4f6ef7) 18%, transparent)}',
      '.dsh-pe-iconbtn .dsh-pe-spark{display:inline-block;font-size:16px;line-height:1;filter:grayscale(1) brightness(.72);opacity:.55;transition:filter .15s,opacity .15s,transform .15s}',
      '.dsh-pe-iconbtn[data-active="true"] .dsh-pe-spark{filter:none;opacity:1;transform:scale(1.06)}',
      '.dsh-pe-spark{font-size:13px;line-height:1}',
      '.dsh-pe-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.42);display:flex;align-items:center;justify-content:center;padding:24px}',
      '.dsh-pe-panel{width:min(680px, 100%);max-height:82vh;display:flex;flex-direction:column;background:var(--dsw-specific-input-major, Canvas);color:var(--dsw-alias-label-primary, CanvasText);border:1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35));border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.4);overflow:hidden;font-family:var(--dsw-font-family, inherit)}',
      '.dsh-pe-head{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25))}',
      '.dsh-pe-title{font-size:14px;font-weight:600;flex:1}',
      '.dsh-pe-x{width:26px;height:26px;border-radius:8px;border:none;background:transparent;color:inherit;font-size:16px;line-height:1;cursor:pointer}',
      '.dsh-pe-x:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12))}',
      '.dsh-pe-body{padding:12px 16px 16px;overflow:auto;display:flex;flex-direction:column;gap:10px}',
      '.dsh-pe-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary, inherit)}',
      '.dsh-pe-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4f6ef7) 14%, transparent);color:var(--dsw-alias-state-business-primary, #4f6ef7)}',
      '.dsh-pe-badge[data-mode="template"]{background:rgba(196,140,20,.16);color:#c48c14}',
      '.dsh-pe-note{padding:8px 10px;border-radius:8px;background:rgba(196,140,20,.12);color:var(--dsw-alias-label-secondary, inherit);font-size:12px;line-height:1.5;word-break:break-word}',
      '.dsh-pe-tabs{display:flex;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25))}',
      '.dsh-pe-tab{height:28px;padding:0 10px;border:none;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary, inherit);font:inherit;font-size:12px;cursor:pointer}',
      '.dsh-pe-tab[data-on="true"]{color:var(--dsw-alias-state-business-primary, #4f6ef7);border-bottom-color:var(--dsw-alias-state-business-primary, #4f6ef7);font-weight:600}',
      '.dsh-pe-pre{margin:0;padding:10px 12px;border-radius:10px;background:rgba(127,127,127,.1);font-family:var(--dsw-font-family, inherit);font-size:12.5px;line-height:1.65;white-space:pre-wrap;word-break:break-word;max-height:34vh;overflow:auto}',
      '.dsh-pe-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.dsh-pe-btn{height:28px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35));background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}',
      '.dsh-pe-btn:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12))}',
      '.dsh-pe-btn[data-primary="true"]{background:var(--dsw-alias-state-business-primary, #4f6ef7);border-color:transparent;color:#fff}',
      '.dsh-pe-btn:disabled{opacity:.55;cursor:default}',
      '.dsh-pe-input{width:100%;box-sizing:border-box;min-height:64px;max-height:140px;resize:vertical;padding:8px 10px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35));background:transparent;color:inherit;font:inherit;font-size:12.5px;line-height:1.5}',
      '.dsh-pe-sep{border:none;border-top:1px dashed var(--dsw-alias-border-l2, rgba(127,127,127,.3));margin:4px 0}',
      '.dsh-pe-hint{font-size:11px;color:var(--dsw-alias-label-caption, inherit);line-height:1.5}',
    ].join('\n')

    function ensureStyle() {
      if (typeof document === 'undefined') return () => {}
      if (document.getElementById(STYLE_ID)) return () => {}
      const el = document.createElement('style')
      el.id = STYLE_ID
      el.textContent = CSS
      document.head.appendChild(el)
      return () => { try { el.remove() } catch (e) {} }
    }

    async function api(path, init) {
      const res = await fetch(BASE + path, Object.assign({ credentials: 'same-origin' }, init || {}))
      let data = {}
      try { data = await res.json() } catch (e) {}
      if (!res.ok || data.ok === false) throw new Error(data.error || ('HTTP ' + res.status))
      return data
    }
    function fmtTime(ts) {
      try {
        const d = new Date(ts)
        const p = (n) => String(n).padStart(2, '0')
        return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
      } catch (e) { return '' }
    }
    function copyText(t) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); return true }
      } catch (e) {}
      return false
    }

    function EnhancementToggle(props) {
      const sid = props && props.sessionId ? String(props.sessionId) : ''
      const [enabled, setEnabled] = useState(null)
      const [last, setLast] = useState(null)
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')
      const [open, setOpen] = useState(false)
      const [tab, setTab] = useState('enhanced')
      const [copied, setCopied] = useState('')
      const [pvText, setPvText] = useState('')
      const [pv, setPv] = useState(null)
      const [pvBusy, setPvBusy] = useState(false)
      const alive = useRef(true)

      const refresh = useCallback(async () => {
        if (!sid) return
        try {
          const d = await api('/state?session=' + encodeURIComponent(sid))
          if (!alive.current) return
          setEnabled(d.enabled)
          setLast(d.last || null)
          setErr('')
        } catch (e) { if (alive.current) setErr(e && e.message ? e.message : String(e)) }
      }, [sid])

      useEffect(() => {
        alive.current = true
        refresh()
        const timer = setInterval(() => { if (document.visibilityState !== 'hidden') refresh() }, 3000)
        return () => { alive.current = false; clearInterval(timer) }
      }, [refresh])

      const toggle = async () => {
        if (busy || enabled === null) return
        setBusy(true)
        try {
          const d = await api('/toggle', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: !enabled, session: sid }) })
          if (!alive.current) return
          setEnabled(d.enabled)
          setLast(d.last || null)
          setErr('')
        } catch (e) { if (alive.current) setErr(e && e.message ? e.message : String(e)) }
        finally { if (alive.current) setBusy(false) }
      }

      const doPreview = async () => {
        const text = pvText.trim()
        if (!text || pvBusy) return
        setPvBusy(true)
        try {
          const d = await api('/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text, session: sid }) })
          if (alive.current) setPv(d)
        } catch (e) { if (alive.current) setPv({ error: e && e.message ? e.message : String(e) }) }
        finally { if (alive.current) setPvBusy(false) }
      }

      const doCopy = (which) => {
        if (!last) return
        const t = which === 'original' ? last.original : (which === 'full' ? ('【提示词增强已开启】\n\n════ 增强后的提示词 ════\n' + last.enhanced + '\n\n════ 用户原始输入（未修改）════\n' + last.original) : last.enhanced)
        if (copyText(t)) { setCopied(which); setTimeout(() => setCopied(''), 1500) }
      }

      const active = enabled === true
      const stateText = enabled === null ? '…' : (active ? '已开启' : '已关闭')
      const toggleEl = h('button', {
        type: 'button',
        className: 'dsh-pe-iconbtn',
        'data-active': active ? 'true' : 'false',
        'data-testid': 'prompt-enhancer-toggle',
        'aria-pressed': active,
        'aria-label': '提示词增强：' + (enabled === null ? '加载中' : (active ? '已开启' : '已关闭')),
        title: active
          ? '提示词增强：已开启（彩色）· 点击关闭 · 右键查看上次增强与预览'
          : '提示词增强：已关闭（灰色）· 点击开启 · 右键查看上次增强与预览',
        disabled: busy || enabled === null,
        onClick: toggle,
        onContextMenu: (e) => { e.preventDefault(); setTab('enhanced'); setOpen(true) },
      },
        h('span', { className: 'dsh-pe-spark', 'aria-hidden': 'true' }, '✨')
      )

      const renderView = () => {
        if (tab === 'original') {
          return h('pre', { className: 'dsh-pe-pre', 'data-testid': 'prompt-enhancer-original' }, last ? last.original : '')
        }
        return h('pre', { className: 'dsh-pe-pre', 'data-testid': 'prompt-enhancer-enhanced' }, last ? last.enhanced : '')
      }

      const panel = open ? h('div', {
        className: 'dsh-pe-overlay',
        onClick: (e) => { if (e.target === e.currentTarget) setOpen(false) },
      },
        h('div', { className: 'dsh-pe-panel', role: 'dialog', 'aria-label': '提示词增强详情', 'data-testid': 'prompt-enhancer-panel' },
          h('div', { className: 'dsh-pe-head' },
            h('span', { className: 'dsh-pe-spark', 'aria-hidden': 'true' }, '✨'),
            h('span', { className: 'dsh-pe-title' }, '提示词增强 · 追溯与预览'),
            h('span', { className: 'dsh-pe-hint' }, '当前：' + stateText),
            h('button', { type: 'button', className: 'dsh-pe-x', 'aria-label': '关闭', onClick: () => setOpen(false) }, '×')
          ),
          h('div', { className: 'dsh-pe-body' },
            last ? h('div', { className: 'dsh-pe-meta' },
              h('span', { className: 'dsh-pe-badge', 'data-mode': last.mode || 'template' },
                last.mode === 'llm' ? ('LLM 改写 · ' + (last.provider || '') + ' / ' + (last.model || '')) : '确定性模板兜底'),
              h('span', null, '发送时间 ' + fmtTime(last.at)),
              h('span', null, '实际发送 ' + (last.chars || 0) + ' 字符')
            ) : h('div', { className: 'dsh-pe-hint' }, '本会话还没有增强记录。保持「提示词增强」开启并发送一条消息后，这里会显示最近一次增强的内容。'),
            last && last.error ? h('div', { className: 'dsh-pe-note', 'data-testid': 'prompt-enhancer-error' }, 'LLM 改写未生效，已自动使用确定性模板兜底。原因：' + last.error) : null,
            last ? h('div', { className: 'dsh-pe-tabs' },
              h('button', { type: 'button', className: 'dsh-pe-tab', 'data-on': tab === 'enhanced' ? 'true' : 'false', onClick: () => setTab('enhanced') }, '增强后的提示词'),
              h('button', { type: 'button', className: 'dsh-pe-tab', 'data-on': tab === 'original' ? 'true' : 'false', onClick: () => setTab('original') }, '用户原始输入')
            ) : null,
            last ? renderView() : null,
            last ? h('div', { className: 'dsh-pe-actions' },
              h('button', { type: 'button', className: 'dsh-pe-btn', onClick: () => doCopy(tab) }, copied === tab ? '已复制 ✓' : (tab === 'original' ? '复制原始输入' : '复制增强后提示词')),
              h('span', { className: 'dsh-pe-hint' }, '发送时消息正文 = 增强后的提示词 + 用户原始输入（附在末尾供核对）')
            ) : null,
            h('hr', { className: 'dsh-pe-sep' }),
            h('div', { className: 'dsh-pe-hint' }, '试写预览（不发送、不写入会话；用当前会话所选模型改写，失败时模板兜底）'),
            h('textarea', {
              className: 'dsh-pe-input',
              'data-testid': 'prompt-enhancer-preview-input',
              placeholder: '输入一段提示词，例如：帮我写个周报',
              value: pvText,
              onChange: (e) => setPvText(e.target.value),
            }),
            h('div', { className: 'dsh-pe-actions' },
              h('button', { type: 'button', className: 'dsh-pe-btn', 'data-primary': 'true', disabled: pvBusy || !pvText.trim(), onClick: doPreview }, pvBusy ? '增强中…' : '预览增强效果')
            ),
            pv ? h('div', { 'data-testid': 'prompt-enhancer-preview-result' },
              pv.error ? h('div', { className: 'dsh-pe-note' }, '预览失败：' + pv.error) : h('div', null,
                h('div', { className: 'dsh-pe-meta' },
                  h('span', { className: 'dsh-pe-badge', 'data-mode': pv.mode || 'template' }, pv.mode === 'llm' ? ('LLM 改写 · ' + (pv.provider || '') + ' / ' + (pv.model || '')) : '确定性模板兜底'),
                  pv.error ? h('span', null, '（LLM 失败原因：' + pv.error + '）') : null
                ),
                h('pre', { className: 'dsh-pe-pre' }, pv.enhanced || '')
              )
            ) : null
          )
        )
      ) : null

      const canPortal = panel && typeof document !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function'
      return h(React.Fragment, null,
        h('span', { className: 'dsh-pe-wrap' },
          toggleEl,
          err ? h('span', { className: 'dsh-pe-hint', title: err, 'data-testid': 'prompt-enhancer-sync-error' }, '!') : null
        ),
        canPortal ? ReactDOM.createPortal(panel, document.body) : panel
      )
    }

    const inject = ['slots']
    function apply(ctx) {
      const removeStyle = ensureStyle()
      if (ctx && typeof ctx.effect === 'function') {
        ctx.effect(() => () => { try { removeStyle() } catch (e) {} })
      }
      ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
        name: 'conversation.input.right',
        id: 'prompt-enhancer',
        order: 20,
      }, EnhancementToggle))
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
