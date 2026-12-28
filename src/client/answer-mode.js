window.__ModuleLoader__.load({
  id: '@local/session-control-answer-mode',
  factory(require, shared = {}) {
    const React = require('react')
    const h = React.createElement
    const tooltip = shared.tooltip ?? (typeof createTooltip === 'function' ? createTooltip(React) : null)
    const Tooltip = tooltip ? tooltip.Tooltip : null
    shared.createAnswerModeStore = createStore
    shared.CheckGlyph = CheckGlyph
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
          if (state.status === 'idle' || (force && state.status === 'error')) publish({ status: 'loading', canSwitch: false, error: null })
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
      const stroke = { stroke: 'currentColor', strokeWidth: 1.3, vectorEffect: 'non-scaling-stroke', strokeLinecap: 'round', strokeLinejoin: 'round' }
      if (mode === 'agent') return h('svg', common, h('path', { d: 'M9.2 1.8 3.5 9h3.2L6.3 14.2 12.5 7H9.2V1.8Z', ...stroke }))
      return h('svg', common, h('path', { d: 'M3 3.5h10a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H7l-3 2.5v-2.5H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z', ...stroke }))
    }

    // Same outline check as the native menu row (ui-primitives IconCheckOutlineRegular).
    function CheckGlyph() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2.25 8.5L5.49732 11.7473C5.90519 12.1552 6.57263 12.1344 6.95426 11.7018L13.75 4', stroke: 'currentColor', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' }))
    }

    const useFloatingEffect = React.useLayoutEffect ?? React.useEffect
    const floatingProps = { popover: 'manual' }
    let controlSequence = 0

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
      const [dismissedError, setDismissedError] = React.useState(null)
      const [controlId] = React.useState(() => 'sc-answer-mode-' + ++controlSequence)
      const [notice, setNotice] = React.useState(null)
      const noticeSeq = React.useRef(0)
      const root = React.useRef(null)
      const trigger = React.useRef(null)
      const menu = React.useRef(null)
      const noticeBubble = React.useRef(null)
      const errorBubble = React.useRef(null)
      const focusLast = React.useRef(false)
      const currentSession = React.useRef(id)
      currentSession.current = id
      // Saving and loading still disable the trigger. A running turn does not:
      // the trigger stays in its normal colour and a click explains the refusal.
      const loading = state.status === 'loading' || state.status === 'idle'
      const disabled = loading
      const error = state.status === 'error' ? state.error : null
      const errorOpen = Boolean(error && (dismissedError?.id !== id || dismissedError?.error !== error))
      const menuOpen = open && state.status === 'ready' && !state.saving && !busy && state.canSwitch === true
      const blocked = state.status === 'ready' && (state.saving || busy || state.canSwitch !== true)
      const selected = state.modes.find(mode => mode.id === state.mode)
      const label = state.saving ? '切换中…' : (selected?.label ?? (loading ? '加载模式…' : '模式异常'))
      const reason = busy
        ? '正在回答，暂时不能切换模式。'
        : state.saving
          ? '正在保存回答模式。'
          : state.error || state.reason
            || (state.status !== 'ready'
              ? '正在读取回答模式。'
              : !state.canSwitch ? '当前暂时无法切换回答模式。' : selected?.description || '选择本会话的回答模式。')
      const displayReason = reason.replace(/。$/u, '')
      function showNotice(text) {
        noticeSeq.current += 1
        setNotice({ seq: noticeSeq.current, id, text: text.replace(/。$/u, '') })
      }

      React.useEffect(() => {
        setOpen(false)
        setNotice(null)
        if (hidden) return undefined
        // 强制刷新以覆盖回答期间发出的旧轮询请求。
        void session.load(true)
        // busy 变化会重置本效果并立即刷新。
        const timer = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) void session.load() }, IDLE_POLL_MS)
        return () => clearInterval(timer)
      }, [session, hidden, busy])

      React.useEffect(() => {
        if (state.status !== 'ready' || blocked) setOpen(false)
      }, [state.status, blocked])

      React.useEffect(() => {
        if (state.status === 'ready') setDismissedError(null)
      }, [state.status, id])

      React.useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), 4000)
        if (timer && typeof timer.unref === 'function') timer.unref()
        return () => clearTimeout(timer)
      }, [notice])

      const activeNotice = !hidden && notice?.id === id ? notice : null
      const showingMenu = !hidden && menuOpen
      const showingError = !hidden && errorOpen
      const dismissError = () => setDismissedError({ id, error })
      const restoreFocus = () => trigger.current?.focus({ preventScroll: true })
      function close() {
        if (showingError) dismissError()
        setNotice(null)
        setOpen(false)
        restoreFocus()
      }

      useFloatingEffect(() => {
        if (!showingMenu) return undefined
        const cleanUp = tooltip?.mountFloating(trigger.current, menu.current)
        const items = menu.current?.querySelectorAll('[role="menuitemradio"]')
        const active = focusLast.current ? items?.[items.length - 1]
          : menu.current?.querySelector('[aria-checked="true"]') || items?.[0]
        active?.focus({ preventScroll: true })
        active?.scrollIntoView?.({ block: 'nearest' })
        return cleanUp
      }, [showingMenu])

      useFloatingEffect(() => {
        if (activeNotice) return tooltip?.mountFloating(trigger.current, noticeBubble.current)
        return undefined
      }, [activeNotice])

      useFloatingEffect(() => {
        if (showingError) return tooltip?.mountFloating(trigger.current, errorBubble.current)
        return undefined
      }, [showingError])

      React.useEffect(() => {
        if (!showingMenu && !showingError && !activeNotice) return undefined
        const outside = event => {
          if (root.current?.contains(event.target)) return
          if (showingError) dismissError()
          setOpen(false)
          setNotice(null)
        }
        const escape = event => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          const hadFocus = root.current?.contains(document.activeElement)
          if (showingError) dismissError()
          setOpen(false)
          setNotice(null)
          if (hadFocus) restoreFocus()
        }
        document.addEventListener('pointerdown', outside, true)
        document.addEventListener('keydown', escape)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          document.removeEventListener('keydown', escape)
        }
      }, [showingMenu, showingError, activeNotice, id, error])

      function onMenuKey(event) {
        if (event.key === 'Escape') { event.preventDefault(); close(); return }
        if (event.key === 'Tab') { restoreFocus(); setOpen(false); return }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const entries = [...(menu.current?.querySelectorAll('[role="menuitemradio"]') || [])]
        if (entries.length === 0) return
        const current = entries.indexOf(document.activeElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length
        entries[next]?.focus()
      }
      function choose(mode) {
        restoreFocus()
        setOpen(false)
        void session.select(mode)
      }

      function openMenu(last = false) {
        if (disabled || state.saving) return
        if (error) {
          if (showingError) dismissError()
          else setDismissedError(null)
          return
        }
        if (blocked) { showNotice(displayReason); return }
        if (showingMenu) { setOpen(false); return }
        focusLast.current = last
        setNotice(null)
        setOpen(true)
        void session.load()
      }

      async function retry() {
        const retryHadFocus = errorBubble.current?.contains(document.activeElement)
        await session.load(true)
        if (retryHadFocus && currentSession.current === id && document.activeElement === document.body) restoreFocus()
      }

      if (hidden) return null
      const triggerButton = h('button', {
        ref: trigger, type: 'button', className: 'am-trigger', disabled,
        'aria-label': '回答模式：' + label,
        'aria-haspopup': error ? undefined : 'menu',
        'aria-controls': showingMenu || showingError ? controlId : undefined,
        'aria-expanded': showingMenu || showingError,
        'aria-busy': state.saving || loading,
        'aria-disabled': blocked || undefined,
        onClick: () => openMenu(),
        onKeyDown: event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            openMenu(event.key === 'ArrowUp')
          } else if (event.key === 'Escape' && (showingMenu || showingError || activeNotice)) {
            event.preventDefault()
            close()
          }
        },
      }, h('span', { className: 'am-glyph', 'aria-hidden': true }, loading || state.saving
        ? h('span', { className: 'am-spinner' }) : h(ModeGlyph, { mode: state.mode })),
      h('span', { className: 'am-label' }, label),
      h('span', { className: 'am-caret' + (showingMenu || showingError ? ' is-open' : ''), 'aria-hidden': true },
        h('svg', { width: 14, height: 14, viewBox: '1 1 14 14', fill: 'none' },
          h('path', { d: 'M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6', stroke: 'currentColor', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' }))))
      const triggerWrap = h('span', { className: 'am-trigger-wrap' + (disabled ? ' is-disabled' : '') }, triggerButton)
      const triggerNode = Tooltip
        ? disabled
          ? h(Tooltip, { label: displayReason, side: 'top', delayMs: 250, maxWidth: 300 }, triggerWrap)
          : h('span', { className: 'am-trigger-wrap' },
            h(Tooltip, { label: displayReason, side: 'top', delayMs: 250, maxWidth: 300,
              disabled: showingMenu || showingError || Boolean(activeNotice) }, triggerButton))
        : triggerWrap
      return h('div', { className: 'am-control', ref: root },
        triggerNode,
        activeNotice ? h('span', { ...floatingProps, ref: noticeBubble, key: activeNotice.seq, className: 'am-notice', role: 'status' }, activeNotice.text) : null,
        showingMenu ? h('div', { ...floatingProps, className: 'am-menu', id: controlId, role: 'menu', 'aria-label': '回答模式',
          ref: menu, onKeyDown: onMenuKey, 'data-menu-material': 'translucent' },
        state.modes.map(mode => h('button', {
          key: mode.id, type: 'button', className: 'am-option', role: 'menuitemradio',
          'aria-checked': state.mode === mode.id, 'aria-label': mode.label,
          'aria-describedby': controlId + '-' + mode.id, tabIndex: -1, onClick: () => choose(mode.id),
        }, h('span', { className: 'am-option-copy' }, h('span', { className: 'am-option-label' }, mode.label),
          h('span', { className: 'am-description', id: controlId + '-' + mode.id }, mode.description)),
        h('span', { className: 'am-check', 'aria-hidden': true }, state.mode === mode.id ? h(CheckGlyph) : null)))) : null,
        showingError ? h('div', { ...floatingProps, className: 'am-error', id: controlId, ref: errorBubble },
          h('span', { role: 'alert' }, error.replace(/。$/u, '')),
          h('button', { type: 'button', className: 'am-retry', onClick: retry }, '重试')) : null)
    }

    const CSS = `
.am-control{display:inline-flex;align-items:center;min-width:0;font:inherit}
.am-trigger-wrap{display:inline-flex;min-width:0}
.am-trigger{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:min(220px,35vw);height:28px;padding:0 4px 0 12px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;font-weight:500;white-space:nowrap;cursor:pointer}
.am-trigger[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary)}
.am-trigger:disabled{color:var(--dsw-alias-label-secondary);cursor:default}
.am-glyph,.am-caret,.am-check{display:grid;place-items:center;flex:none}
.am-glyph{width:16px;height:16px}
.am-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.am-caret{transition:transform 120ms var(--ds-ease-in-out)}
.am-caret.is-open{transform:rotate(180deg)}
.am-spinner{width:12px;height:12px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-top-color:currentColor;border-radius:50%;corner-shape:round;animation:am-spin .8s linear infinite}
.am-menu,.am-error,.am-notice{position:fixed;inset:auto;margin:0;z-index:100;box-sizing:border-box;visibility:hidden;overflow:auto;border:0;width:max-content;max-width:min(360px,calc(100vw - 24px));max-height:calc(100vh - 24px);font:inherit;font-size:13px;line-height:20px;overflow-wrap:anywhere}
.am-menu,.am-error{isolation:isolate;min-width:min(144px,calc(100vw - 24px));background:var(--dsw-menu-surface-fill);backdrop-filter:var(--dsw-menu-backdrop-filter);color:var(--dsw-alias-label-primary);border-radius:var(--dsw-radius-lg);box-shadow:var(--dsw-elevation-prominent)}
.am-menu{padding:4px}
.am-option{display:flex;align-items:flex-start;gap:8px;width:100%;min-height:36px;box-sizing:border-box;padding:6px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:13px;line-height:20px;text-align:start}
.am-option-copy{display:grid;flex:1;min-width:0;max-width:280px;gap:2px}
.am-option-label{font-weight:500}
.am-description{color:var(--dsw-alias-label-secondary)}
.am-check{width:14px;height:20px}
.am-notice{max-width:min(300px,calc(100vw - 24px));padding:3px 7px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);color:var(--dsw-alias-tooltip-label);pointer-events:none}
.am-error{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px;border-inline-start:2px solid var(--dsw-alias-state-error-primary)}
.am-error span{flex:1 1 10rem}
.am-retry{flex:none;min-height:28px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;font:inherit;cursor:pointer;padding:4px 8px}
.am-trigger:focus-visible,.am-option:focus-visible,.am-retry:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}
:where(html[data-platform="darwin"]) :is(.am-menu,.am-error,.am-notice){-webkit-app-region:no-drag}
@media (hover:hover){.am-trigger:hover:enabled,.am-option:hover,.am-retry:hover{background:var(--dsw-alias-interactive-bg-hover)}.am-trigger[aria-expanded="true"]:hover{background:var(--dsw-alias-interactive-bg-active)}}
@media(prefers-reduced-motion:reduce){.am-caret{transition:none}.am-spinner{animation:none}}
@keyframes am-spin{to{transform:rotate(1turn)}}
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
