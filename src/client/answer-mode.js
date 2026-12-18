window.__ModuleLoader__.load({
  id: '@local/session-control-answer-mode',
  factory(require, shared = {}) {
    const React = require('react')
    const h = React.createElement
    const tooltip = shared.tooltip ?? (typeof createTooltip === 'function' ? createTooltip(React) : null)
    const Tooltip = tooltip ? tooltip.Tooltip : null
    if (shared) shared.createAnswerModeStore = createStore
    const PATH = '/assist-suite/answer-mode'
    const FEATURE_STORE_KEY = '__SESSION_CONTROL_FEATURES__'
    const EMPTY_SNAPSHOT = Object.freeze({ features: [], pending: {} })
    const INERT_STORE = Object.freeze({ getSnapshot: () => EMPTY_SNAPSHOT, subscribe: () => () => {}, isEnabled: () => true })

    /** The shared switch store, or an inert stand-in when this surface runs without it. */
    function featureStore() {
      const store = typeof window !== 'undefined' ? window[FEATURE_STORE_KEY] : undefined
      return store !== undefined && store !== null && typeof store.getSnapshot === 'function' ? store : INERT_STORE
    }
    // The host's Agent can trail the Session it serves by a few hundred milliseconds.
    const NOT_READY_TRIES = 20
    const NOT_READY_DELAY_MS = 250
    const IDLE_POLL_MS = 1000
    const MODES = [
      { id: 'chat', label: '讨论', description: '只读，不改文件' },
      { id: 'agent', label: '执行', description: '可使用全部工具' },
    ]
    const MODE_ALIASES = { chat: 'chat', plan: 'chat', debug: 'agent', agent: 'agent' }
    const normalizeMode = value => typeof value === 'string' && Object.hasOwn(MODE_ALIASES, value) ? MODE_ALIASES[value] : null
    const modeIds = new Set(MODES.map(mode => mode.id))
    const isSession = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id) && id !== 'new' && id !== 'undefined'

    function createStore(fetchImpl = (...args) => fetch(...args)) {
      const sessions = new Map()
      function forSession(sessionId) {
        const id = String(sessionId ?? '')
        if (sessions.has(id)) return sessions.get(id)
        let state = { status: 'idle', mode: null, modes: MODES, canSwitch: false, error: null, saving: false, reason: '' }
        let generation = 0
        let loading = null
        let pending = 0
        const listeners = new Set()
        const publish = patch => {
          state = { ...state, ...patch }
          for (const listener of listeners) listener()
        }
        async function request(options) {
          const response = await fetchImpl(PATH + (options ? '' : '?sessionId=' + encodeURIComponent(id)), {
            credentials: 'same-origin', cache: 'no-store',
            ...(options ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: id, mode: options.mode }) } : {}),
          })
          const payload = await response.json().catch(() => null)
          if (!response.ok || payload?.ok !== true) {
            const message = payload?.error?.message || '无法读取回答模式，请重试。'
            const failure = new Error(message)
            // Keep both, because a 404 means "not yet" for a Session the host is still composing.
            failure.code = payload?.error?.code
            failure.status = response.status
            throw failure
          }
          const value = payload.data
          const mode = value?.mode === null ? null : normalizeMode(value?.mode)
          if (!value || (value.mode !== null && mode === null) || typeof value.canSwitch !== 'boolean') {
            throw new Error('回答模式状态无效，请刷新重试。')
          }
          const suppliedModes = Array.isArray(value.modes) ? value.modes : []
          const twoModeCatalog = suppliedModes.length === 2
            && suppliedModes.every(entry => entry?.id === 'chat' || entry?.id === 'agent')
          const modes = MODES.map(mode => {
            const supplied = twoModeCatalog ? suppliedModes.find(entry => entry?.id === mode.id) : null
            return supplied && typeof supplied.label === 'string' && typeof supplied.description === 'string' ? { ...mode, label: supplied.label, description: supplied.description } : mode
          })
          return { mode, canSwitch: value.canSwitch, modes, reason: typeof value.reason === 'string' ? value.reason : '' }
        }
        async function load(force = false) {
          if (!isSession(id)) {
            publish({ status: 'error', canSwitch: false, error: '当前会话尚未就绪。' })
            return false
          }
          if (state.saving) return false
          if (loading && !force) return loading
          const current = ++generation
          if (state.status !== 'ready') publish({ status: 'loading', canSwitch: false, error: null })
          loading = (async () => {
            try {
              const value = await request()
              pending = 0
              if (current === generation) publish({ ...value, status: 'ready', error: null })
              return current === generation
            } catch (error) {
              // A Session the host has not composed yet answers 404. That is a
              // "not yet", so stay in loading and ask again instead of showing
              // 模式异常 for a Session that is one poll away from working.
              if (error?.code === 'SESSION_NOT_FOUND' && pending < NOT_READY_TRIES) {
                pending += 1
                if (current === generation) publish({ status: 'loading', canSwitch: false, error: null })
                setTimeout(() => { if (current === generation) void load() }, NOT_READY_DELAY_MS)
                return false
              }
              pending = 0
              if (current === generation) publish({ status: 'error', canSwitch: false, error: error instanceof Error ? error.message : '回答模式加载失败，请重试。' })
              return false
            } finally { if (current === generation) loading = null }
          })()
          return loading
        }
        async function select(mode) {
          const target = normalizeMode(mode)
          if (target === null || !modeIds.has(target) || state.saving || state.status !== 'ready' || !state.canSwitch) return false
          const current = ++generation
          pending = 0
          loading = null
          publish({ saving: true, error: null })
          try {
            const value = await request({ mode: target })
            if (current === generation) publish({ ...value, status: 'ready', saving: false, error: null })
            return current === generation
          } catch (error) {
            if (current === generation) publish({ status: 'error', saving: false, canSwitch: false, error: error instanceof Error ? error.message : '模式保存失败，请重新读取状态。' })
            return false
          }
        }
        const session = {
          subscribe(listener) {
            listeners.add(listener)
            return () => {
              listeners.delete(listener)
              // Evict idle entries so the store does not grow with every
              // conversation opened over the page's lifetime.
              if (listeners.size === 0 && loading === null && !state.saving) sessions.delete(id)
            }
          },
          getSnapshot: () => state, load, select,
        }
        sessions.set(id, session)
        return session
      }
      return { forSession }
    }

    function ModeGlyph({ mode }) {
      const common = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true }
      const stroke = { stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }
      if (mode === 'agent') return h('svg', common, h('path', { d: 'M9.2 1.8 3.5 9h3.2L6.3 14.2 12.5 7H9.2V1.8Z', ...stroke }))
      return h('svg', common, h('path', { d: 'M3 3.5h10a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H7l-3 2.5v-2.5H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z', ...stroke }))
    }

    // Same outline check as the native menu row (ui-primitives IconCheckOutlineRegular).
    function CheckGlyph() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2.25 8.5L5.49732 11.7473C5.90519 12.1552 6.57263 12.1344 6.95426 11.7018L13.75 4', stroke: 'currentColor', strokeWidth: 1 }))
    }

    function ModeButton(props) {
      const id = String(props.sessionId ?? '')
      const session = props.store.forSession(id)
      const state = React.useSyncExternalStore(session.subscribe, session.getSnapshot)
      // The panel switch: hidden and idle while answer mode is off; every hook
      // still runs so flipping it back on does not change the hook order.
      const features = featureStore()
      React.useSyncExternalStore(features.subscribe, features.getSnapshot)
      const hidden = !features.isEnabled('answerMode')
      const running = typeof props.useSession === 'function' ? props.useSession(snapshot => snapshot?.running === true || snapshot?.removed === true) : false
      const phase = typeof props.useInput === 'function' ? props.useInput(snapshot => snapshot?.phase) : 'plain'
      const busy = running || (typeof phase === 'string' && phase !== 'plain')
      const [open, setOpen] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const noticeSeq = React.useRef(0)
      const root = React.useRef(null)
      const trigger = React.useRef(null)
      const menu = React.useRef(null)
      const currentSession = React.useRef(id)
      currentSession.current = id
      // Saving and loading still disable the trigger. A running turn does not:
      // the trigger stays in its normal colour and a click explains the refusal.
      const disabled = state.saving || state.status !== 'ready'
      const blocked = !disabled && (busy || state.canSwitch !== true)
      const selected = state.modes.find(mode => mode.id === state.mode)
      const label = state.saving ? '切换中…' : state.status === 'loading' || state.status === 'idle' ? '加载模式…' : selected?.label ?? '模式异常'
      const reason = busy
        ? '正在回答，暂时不能切换模式。'
        : state.saving
          ? '正在保存回答模式。'
          : state.error || state.reason
            || (state.status !== 'ready'
              ? '正在读取回答模式。'
              : !state.canSwitch ? '当前暂时无法切换回答模式。' : selected?.description || '选择本会话的回答模式。')
      function showNotice(text) {
        noticeSeq.current += 1
        setNotice({ seq: noticeSeq.current, text })
      }

      React.useEffect(() => {
        setOpen(false)
        if (hidden) return undefined
        // 强制刷新以覆盖回答期间发出的旧轮询请求。
        void session.load(true)
        // busy 变化会重置本效果并立即刷新。
        const timer = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) void session.load() }, IDLE_POLL_MS)
        return () => clearInterval(timer)
      }, [session, hidden, busy])

      React.useEffect(() => {
        if (disabled || blocked) setOpen(false)
      }, [disabled, blocked])

      React.useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), 4000)
        if (timer && typeof timer.unref === 'function') timer.unref()
        return () => clearTimeout(timer)
      }, [notice])

      React.useEffect(() => {
        if (notice === null) return undefined
        const outside = event => { if (!root.current?.contains(event.target)) setNotice(null) }
        document.addEventListener('pointerdown', outside)
        return () => document.removeEventListener('pointerdown', outside)
      }, [notice])

      React.useEffect(() => {
        if (!open) return undefined
        const outside = event => { if (!root.current?.contains(event.target)) setOpen(false) }
        document.addEventListener('pointerdown', outside)
        const active = menu.current?.querySelector('[aria-checked="true"]') || menu.current?.querySelector('[role="menuitemradio"]')
        active?.focus()
        return () => document.removeEventListener('pointerdown', outside)
      }, [open])

      function close() { setNotice(null); setOpen(false); trigger.current?.focus() }
      function onMenuKey(event) {
        if (event.key === 'Escape') { event.preventDefault(); close(); return }
        if (event.key === 'Tab') { setOpen(false); return }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const entries = [...(menu.current?.querySelectorAll('[role="menuitemradio"]') || [])]
        if (entries.length === 0) return
        const current = entries.indexOf(document.activeElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length
        entries[next]?.focus()
      }
      async function choose(mode) {
        const origin = id
        setOpen(false)
        await session.select(mode)
        if (currentSession.current === origin) trigger.current?.focus()
      }

      if (hidden) return null
      const triggerWrap = h('span', { className: 'am-trigger-wrap' + (disabled ? ' is-disabled' : '') },
        h('button', {
          ref: trigger, type: 'button', className: 'am-trigger', disabled,
          'aria-label': '回答模式：' + label, 'aria-haspopup': 'menu',
          'aria-expanded': open, 'aria-busy': state.saving || state.status === 'loading',
          'aria-disabled': blocked || undefined,
          onClick: () => {
            if (disabled) return
            if (blocked) { setOpen(false); showNotice(reason); return }
            if (open) { setOpen(false); return }
            setNotice(null)
            setOpen(true)
            session.load()
          },
          onKeyDown: event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              if (disabled) return
              if (blocked) { showNotice(reason); return }
              setOpen(true)
            } else if (event.key === 'Escape') close()
          },
        }, h('span', { className: 'am-glyph', 'aria-hidden': true }, h(ModeGlyph, { mode: state.mode })), h('span', { className: 'am-label' }, label), h('span', { className: 'am-caret' + (open ? ' is-open' : ''), 'aria-hidden': true }, h('svg', { width: 14, height: 14, viewBox: '1 1 14 14', fill: 'none' }, h('path', { d: 'M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6', stroke: 'currentColor', strokeWidth: 1 })))))
      // 禁用按钮吞悬停，原因放外层；悬停/聚焦提示由共享 Tooltip 渲染。
      const triggerNode = Tooltip
        ? h(Tooltip, { label: reason, side: 'top', align: 'center', delayMs: 250, maxWidth: 300 }, triggerWrap)
        : triggerWrap
      return h('div', { className: 'am-control', ref: root },
        triggerNode,
        notice === null ? null : h('span', { key: notice.seq, className: 'am-notice', role: 'status', 'aria-live': 'polite' }, notice.text),
        open ? h('div', { className: 'am-menu', role: 'menu', 'aria-label': '回答模式', ref: menu, onKeyDown: onMenuKey, 'data-menu-material': 'translucent' },
          state.modes.map(mode => {
            const current = state.mode === mode.id
            const option = h('button', {
              type: 'button', className: 'am-option', role: 'menuitemradio',
              'aria-checked': current, tabIndex: -1,
              onClick: () => choose(mode.id),
            }, h('span', { className: 'am-option-copy' }, h('span', { className: 'am-option-label' }, mode.label), h('span', { className: 'am-description' }, mode.description)), current ? h('span', { className: 'am-check', 'aria-hidden': true }, h(CheckGlyph)) : null);
            return Tooltip ? h(Tooltip, { key: mode.id, label: mode.description, side: 'right', delayMs: 250, maxWidth: 300 }, option) : option;
          }),
        ) : null,
        state.status === 'error' ? h('div', { className: 'am-error', role: 'alert' },
          h('span', null, state.error),
          h('button', { type: 'button', className: 'am-retry', onClick: () => session.load() }, '重试'),
        ) : null,
      )
    }

    const CSS = `
.am-control{position:relative;display:inline-flex;align-items:center;flex:none;font:inherit}
.am-trigger{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:220px;height:28px;padding:0 4px 0 12px;border:none;border-radius:var(--dsw-radius-sm);outline:none;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;font-weight:500;white-space:nowrap;cursor:pointer}
.am-trigger:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.am-trigger-wrap{display:inline-flex;flex:none}.am-trigger-wrap.is-disabled{cursor:default}
.am-trigger:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.am-glyph{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none}.am-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.am-caret{display:inline-flex;flex:0 0 auto;color:var(--dsw-alias-label-caption);transition:transform 120ms ease}.am-caret.is-open{transform:rotate(180deg)}
.am-menu{position:absolute;left:0;bottom:calc(100% + 4px);z-index:100;isolation:isolate;box-sizing:border-box;display:flex;flex-direction:column;gap:0;width:max-content;min-width:min(144px,calc(100vw - 24px));max-width:min(360px,calc(100vw - 24px));padding:4px;border:0;border-radius:var(--dsw-radius-lg);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);animation:am-menu-in 40ms ease-out}
.am-menu::before{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;background:var(--dsw-menu-surface-fill);backdrop-filter:var(--dsw-menu-backdrop-filter);pointer-events:none}
.am-option{display:flex;align-items:center;gap:6px;width:100%;min-height:34px;box-sizing:border-box;padding:6px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;font:inherit;font-size:13px;line-height:20px;text-align:left}
.am-option-copy{display:flex;flex:1;min-width:0;max-width:280px;flex-direction:column;gap:2px}.am-option-label{font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.am-description{font-size:12px;line-height:16px;color:var(--dsw-alias-label-caption);white-space:normal}
.am-check{display:inline-flex;flex:none;align-items:center;justify-content:center;width:14px;height:14px;color:var(--dsw-alias-label-primary)}
.am-notice{position:absolute;left:50%;bottom:calc(100% + 8px);z-index:100;box-sizing:border-box;width:max-content;max-width:min(300px,calc(100vw - 24px));padding:3px 7px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);color:var(--dsw-alias-tooltip-label);font-size:13px;line-height:20px;white-space:pre-line;overflow-wrap:break-word;transform:translateX(-50%);pointer-events:none;animation:am-notice-in 150ms var(--ds-ease-in-out)}
.am-error{position:absolute;bottom:calc(100% + 4px);left:0;z-index:100;isolation:isolate;box-sizing:border-box;display:flex;align-items:center;gap:9px;width:max-content;min-width:min(144px,calc(100vw - 24px));max-width:min(360px,calc(100vw - 24px));padding:8px 7px;border:0;border-radius:var(--dsw-radius-lg);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);background:var(--dsw-menu-surface-fill);backdrop-filter:var(--dsw-menu-backdrop-filter);color:var(--dsw-alias-state-error-primary);font-size:13px;line-height:20px;overflow-wrap:anywhere;box-shadow:var(--dsw-elevation-prominent)}
.am-retry{flex:none;border:0;background:transparent;color:var(--dsw-alias-state-business-primary);font:inherit;cursor:pointer;padding:3px}
.am-retry:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
@keyframes am-menu-in{from{opacity:0}}
@keyframes am-notice-in{from{opacity:0}}
@media (hover:hover){.am-trigger:hover:not(:disabled),.am-option:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.am-option:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}
@media(prefers-reduced-motion:reduce){.am-trigger,.am-caret{transition:none}.am-menu,.am-notice{animation:none}}
@container (max-width:460px){.am-glyph ~ .am-label{display:none}}
` + (tooltip ? tooltip.CSS : '')
    function ensureStyles() {
      if (typeof document === 'undefined') return
      const existing = document.querySelector('style[data-plugin-css="session-control-answer-mode"]')
      if (existing) { if (typeof existing === 'object' && existing.textContent !== CSS) existing.textContent = CSS; return }
      const style = document.createElement('style')
      style.dataset.pluginCss = 'session-control-answer-mode'
      style.textContent = CSS
      document.head.appendChild(style)
    }

    return {
      inject: ['slots'],
      __test: { createStore, ModeButton, MODES, CSS, FEATURE_STORE_KEY, Tooltip },
      // Panel 和 Workbench 摘要共用同一个 store（由构建后的模块传入 shared）。
      apply(ctx) {
        ensureStyles()
        if (typeof ctx.slots?.inject !== 'function' || typeof ctx.slots?.register !== 'function') return
        // A re-applied module keeps the composer entry from its earlier run.
        const tolerant = (register) => {
          try {
            return register()
          } catch (error) {
            if (/already has/u.test(String(error && error.message))) return () => {}
            throw error
          }
        }
        const store = shared.answerModeStore ?? createStore()
        shared.answerModeStore = store
        ctx.effect(() => ctx.slots.inject('conversation.input.left', () => tolerant(() => ctx.slots.register({
          name: 'conversation.input.left', id: 'session-control-answer-mode', order: 10,
          inject: sessionId => ({ store, sessionId: String(sessionId) }),
        }, ModeButton))), 'session-control: composer')
      },
    }
  },
})
