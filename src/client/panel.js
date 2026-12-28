/**
 * 会话控制 — 主面板、协作桥、新会话默认设置与 Workbench 摘要。
 *
 * 与运行中的 DSH 0.4.0-rc.1 对齐：
 *   - 当前会话由 sessions.list 快照中 retainedBy.mainView>0 的行确定；
 *   - 团队状态读 agentTeam 投影，切换调用 remote.agentTeams.setEnabled(sessionId, enabled)；
 *   - 当前 preset 读 agentPreset 投影（列表摘要或 projectionsBySession），只读；
 *   - 新会话默认走 /harness-settings 的 load / save-session-defaults（revision CAS）。
 */
window.__ModuleLoader__.load({
  id: '@local/session-control-panel',
  factory(require, shared = {}) {
    const React = require('react')
    const h = React.createElement
    const tooltip = shared.tooltip ?? null
    const Tooltip = tooltip ? tooltip.Tooltip : null
    const CheckGlyph = shared.CheckGlyph
    const NS = 'session-control'
    const PANEL_ID = 'session-control'
    const RD_PANEL_ID = 'rd-hub'
    const FEATURE_STORE_KEY = '__SESSION_CONTROL_FEATURES__'
    const HARNESS_CHANNEL = '/harness-settings'
    const NAV_VIEWS = ['overview', 'answer-mode', 'team', 'defaults']
    const MODE_LABELS = { chat: '讨论', agent: '执行', plan: '讨论', debug: '执行' }

    const STRINGS = {
      zh: {
        panelName: '会话控制',
        overview: '概览',
        featuresLoading: '正在读取功能开关',
        featureLocked: '该功能已在 profile 配置中关闭',
        title: '会话控制',
        subtitle: '一个地方查看工作预设、回答模式、协作方式和新会话默认。',
        sessionLabel: '当前会话',
        noSession: '没有当前会话。先在左侧打开或新建一个会话。',
        noSessionShort: '没有当前会话',
        presetTitle: '工作预设',
        presetIntro: '标准：使用 DSH 的 standard preset，处理日常对话和通用工程任务。研发：配合研发工作台，按 GitHub Issue 优先流程推进需求、实现与验收。',
        presetStandard: '标准',
        presetCurrent: '当前 preset：{preset}',
        presetUnknown: '当前会话没有可读的 preset 记录。',
        presetReadOnly: '预设由 DSH 的新会话入口选择；这里只读显示，不改写。',
        openRd: '打开研发面板',
        openRdFailed: '无法打开研发面板：{message}',
        modeTitle: '回答模式',
        modeIntro: '讨论只读，执行可使用全部工具。',
        modeLoading: '正在读取回答模式…',
        modeSaving: '正在保存回答模式…',
        modeCurrent: '当前模式：{mode}',
        modeBusy: '请等待本轮及子任务完成或停止回答后再切换模式。',
        modeFeatureOff: '回答模式已在功能开关中关闭；已保存的只读模式不再生效。',
        modeUnavailable: '无法读取回答模式。',
        modeComposerNote: '输入框左侧的模式胶囊使用同一个 store 和 /assist-suite/answer-mode 路由，两处状态一致。',
        retry: '重试',
        teamTitle: '协作方式',
        teamIntro: '单智能体：当前会话自行完成任务。团队协作：根会话及其子代理共享任务板、分工协作。',
        teamSingle: '单智能体',
        teamTeam: '团队协作',
        teamSingleDesc: '当前会话独立完成本轮任务。',
        teamTeamDesc: '根会话与子代理可以共享任务板并分工。',
        teamUnknown: '当前会话没有团队协作状态（宿主未启用 Agent Teams，或会话尚未同步）。',
        teamLockUnknown: '正在等待当前会话的引擎与模型锁定状态，确认前无法切换协作方式。',
        teamChild: '当前会话是子代理，协作方式由所属根会话决定。',
        teamNoApi: '当前宿主未提供 remote.agentTeams 接口，这里只读；输入框下方的协作开关保持不变。',
        teamSaved: '协作方式已更新。',
        teamFailed: '切换协作方式失败：{message}',
        teamBusy: '正在保存协作方式…',
        teamNote: '输入框下方的现有协作开关保持不变，两处修改的是同一份会话状态。',
        teamLocked: '当前会话已锁定引擎与模型，无法切换协作方式。请新建会话。',
        defaultsTitle: '新会话默认',
        defaultsIntro: '来自 Harness 的 /harness-settings（load / save-session-defaults）。仅应用到之后新建的空白根会话一次；已有的、复用的、恢复的与已绑定的会话均不改动。',
        defaultsLoading: '正在读取新会话默认设置…',
        defaultsUnavailable: '无法读取 Harness 的新会话默认设置：{message}。此处只读。',
        defaultsReadOnly: '默认设置只读：当前 profile 的配置不可写，或宿主没有返回可用的 revision。',
        defaultsModel: '默认模型',
        defaultsModelUnset: '未设置（跟随宿主默认）',
        defaultsCollab: '默认协作',
        defaultsCollabUnset: '未设置（跟随宿主默认）',
        defaultsCollabSingle: '单智能体',
        defaultsCollabTeam: '团队协作',
        defaultsCollabToggle: '新会话默认开启团队协作',
        defaultsSaved: '新会话默认已保存。',
        defaultsSaveFailed: '保存新会话默认失败：{message}',
        refresh: '刷新',
        errReadonly: '当前 profile 不可写',
        errConflict: '默认设置已被别处修改，正在重新读取',
        errInvalid: '宿主拒绝了这次修改',
        errUnavailable: '设置通道暂不可用',
        featuresTitle: '功能开关',
        featuresIntro: '只影响本插件。关闭回答模式后输入框胶囊隐藏。',
        featureAnswerMode: '回答模式',
        featureOn: '开启',
        featureOff: '关闭',
        featuresUnavailable: '功能开关读取失败，暂时按开启处理。',
        featuresRefreshFailed: '无法刷新功能开关，仍显示上次读取的状态',
        footerNote: '回答模式沿用 /assist-suite/answer-mode 与 storages/assist-suite/answer-modes；旧 assist-suite 的其它能力不受影响。',
      },
      en: {
        panelName: 'Session control',
        overview: 'Overview',
        featuresLoading: 'Loading feature switches',
        featureLocked: 'This feature is disabled in the profile configuration.',
        title: 'Session control',
        subtitle: 'Work presets, answer mode, collaboration and new-session defaults in one place.',
        sessionLabel: 'Current session',
        noSession: 'No current session. Open or create one from the sidebar.',
        noSessionShort: 'No current session',
        presetTitle: 'Work preset',
        presetIntro: 'Standard uses the DSH standard preset for everyday chat and general engineering. R&D pairs with the R&D workbench: an issue-first workflow from request to verification.',
        presetStandard: 'Standard',
        presetCurrent: 'Current preset: {preset}',
        presetUnknown: 'This session has no readable preset record.',
        presetReadOnly: 'Presets are chosen at DSH new-session entry points; this page only displays the current one.',
        openRd: 'Open R&D panel',
        openRdFailed: 'Could not open the R&D panel: {message}',
        modeTitle: 'Answer mode',
        modeIntro: 'Discuss is read-only; Execute can use every tool.',
        modeLoading: 'Loading answer mode…',
        modeSaving: 'Saving answer mode…',
        modeCurrent: 'Current mode: {mode}',
        modeBusy: 'Wait for this turn and its subagents to finish or stop before switching mode.',
        modeFeatureOff: 'Answer mode is off in the feature switches; saved read-only modes no longer apply.',
        modeUnavailable: 'Could not read answer mode.',
        modeComposerNote: 'The composer mode pill shares this store and the /assist-suite/answer-mode route, so both stay in sync.',
        retry: 'Retry',
        teamTitle: 'Collaboration',
        teamIntro: 'Single agent: the session works alone. Team: the root session and its subagents share a task board and divide work.',
        teamSingle: 'Single agent',
        teamTeam: 'Team',
        teamSingleDesc: 'This session finishes the turn on its own.',
        teamTeamDesc: 'The root session and subagents can share a task board and split the work.',
        teamUnknown: 'No team state for this session (Agent Teams is not enabled, or the session has not synced yet).',
        teamLockUnknown: 'Waiting for the engine and model lock state of this session; collaboration cannot be changed until it is confirmed.',
        teamChild: 'This session is a subagent; its root session decides collaboration.',
        teamNoApi: 'This host does not expose remote.agentTeams; this section is read-only and the composer switch is unchanged.',
        teamSaved: 'Collaboration updated.',
        teamFailed: 'Could not switch collaboration: {message}',
        teamBusy: 'Saving collaboration…',
        teamNote: 'The existing composer switch is unchanged; both edit the same session state.',
        teamLocked: 'This session is locked to an engine and model; collaboration cannot be changed. Create a new session.',
        defaultsTitle: 'New-session defaults',
        defaultsIntro: 'Read and saved through Harness /harness-settings (load / save-session-defaults). Applied once only to newly created blank root sessions; existing, reused, resumed and bound sessions are left unchanged.',
        defaultsLoading: 'Loading new-session defaults…',
        defaultsUnavailable: 'Could not read Harness new-session defaults: {message}. This section is read-only.',
        defaultsReadOnly: 'Defaults are read-only: this profile is not writable, or the host returned no usable revision.',
        defaultsModel: 'Default model',
        defaultsModelUnset: 'Not set (follows the host)',
        defaultsCollab: 'Default collaboration',
        defaultsCollabUnset: 'Not set (follows the host)',
        defaultsCollabSingle: 'Single agent',
        defaultsCollabTeam: 'Team',
        defaultsCollabToggle: 'New sessions use Team by default',
        defaultsSaved: 'New-session defaults saved.',
        defaultsSaveFailed: 'Could not save new-session defaults: {message}',
        refresh: 'Refresh',
        errReadonly: 'this profile is read-only',
        errConflict: 'defaults changed elsewhere; reloading',
        errInvalid: 'the host refused this change',
        errUnavailable: 'the settings channel is unavailable',
        featuresTitle: 'Feature switches',
        featuresIntro: 'These affect only this plugin. Turning answer mode off hides the composer pill.',
        featureAnswerMode: 'Answer mode',
        featureOn: 'On',
        featureOff: 'Off',
        featuresUnavailable: 'Feature switches could not load; they read as on for now.',
        featuresRefreshFailed: 'Could not refresh feature switches. Showing the last loaded state.',
        footerNote: 'Answer mode keeps /assist-suite/answer-mode and storages/assist-suite/answer-modes; other assist-suite features are untouched.',
      },
    }

    function makeT(dict) {
      return (key, params) => {
        let text = typeof dict[key] === 'string' ? dict[key] : key
        if (params && typeof params === 'object') {
          for (const name of Object.keys(params)) {
            const value = params[name] === undefined ? '' : String(params[name])
            text = text.replaceAll('{' + name + '}', value)
          }
        }
        return text
      }
    }
    const fallbackT = makeT(STRINGS.zh)

    const EMPTY_FEATURE_SNAPSHOT = Object.freeze({ status: 'idle', error: '', features: [], catalog: [], persisted: true, pending: {} })
    const INERT_FEATURES = Object.freeze({
      getSnapshot: () => EMPTY_FEATURE_SNAPSHOT,
      subscribe: () => () => {},
      isEnabled: () => true,
      isLocked: () => false,
      toggle: async () => ({ ok: false, error: '功能开关不可用' }),
      refresh: async () => {},
    })
    function featureStore() {
      const store = typeof window !== 'undefined' ? window[FEATURE_STORE_KEY] : undefined
      return store !== undefined && store !== null && typeof store.getSnapshot === 'function' ? store : INERT_FEATURES
    }

    function messageOf(error) {
      return error instanceof Error ? error.message : (typeof error === 'string' ? error : 'unknown error')
    }

    // ----- pure derivations, exported through __test -----
    function normalizeView(view) {
      return NAV_VIEWS.includes(view) ? view : 'overview'
    }

    function createNavigationStore() {
      let state = { view: 'overview', nonce: 0 }
      const listeners = new Set()
      return {
        getSnapshot: () => state,
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
        show(view) {
          state = { view: normalizeView(view), nonce: state.nonce + 1 }
          for (const listener of [...listeners]) { try { listener() } catch {} }
          return state.view
        },
      }
    }

    function createValueBridge() {
      let value = null
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
        set(next) {
          const resolved = next === undefined ? null : next
          if (value === resolved) return
          value = resolved
          for (const listener of [...listeners]) { try { listener() } catch {} }
        },
      }
    }

    function currentSessionId(list) {
      if (!list || !list.byId || typeof list.byId !== 'object') return undefined
      for (const row of Object.values(list.byId)) {
        if (row && row.retainedBy && (row.retainedBy.mainView ?? 0) > 0) return row.id
      }
      return undefined
    }

    function sessionRowOf(list, sessionId) {
      return sessionId && list && list.byId ? list.byId[sessionId] : undefined
    }

    function presetOf(list, sessionId) {
      if (!sessionId) return null
      const values = sessionRowOf(list, sessionId)?.projectionValues
      if (values && typeof values.agentPreset === 'string' && values.agentPreset !== '') return values.agentPreset
      const projected = list?.projectionsBySession?.[sessionId]?.values?.agentPreset
      if (typeof projected === 'string' && projected !== '') return projected
      return null
    }

    function teamEnabledOf(list, sessionId) {
      if (!sessionId) return null
      const projected = list?.projectionsBySession?.[sessionId]?.values?.agentTeam
      if (projected && typeof projected.enabled === 'boolean') return projected.enabled
      const summary = sessionRowOf(list, sessionId)?.projectionValues?.agentTeam
      if (summary && typeof summary.enabled === 'boolean') return summary.enabled
      return null
    }

    function isSubagentSession(sessionsService, list, sessionId) {
      if (!sessionId) return false
      try {
        if (typeof sessionsService?.subagentAddress === 'function' && sessionsService.subagentAddress(sessionId) !== undefined) return true
      } catch {}
      const row = sessionRowOf(list, sessionId)
      return row?.origin === 'subagent'
    }

    function teamLockedOf(list, sessionId) {
      if (!sessionId) return false
      const values = list?.projectionsBySession?.[sessionId]?.values
      if (!values || typeof values !== 'object' || !Object.hasOwn(values, 'modelSelectionLock')) return null
      const lock = values.modelSelectionLock
      if (lock === null) return false
      if (lock === undefined) return null
      if (typeof lock !== 'object' || Array.isArray(lock)) return null
      return lock.selection !== null && lock.selection !== undefined
    }

    function resumeStateOf(list, sessionId) {
      const row = sessionRowOf(list, sessionId)
      return Boolean(row && row.running === true)
    }

    function normalizeHarnessDoc(raw) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
      if (!Array.isArray(raw.engines)) return null
      const defaults = raw.sessionDefaults
      if (defaults === null || typeof defaults !== 'object' || Array.isArray(defaults)) return null
      const revision = Number.isInteger(raw.revision) && raw.revision >= 0 ? raw.revision : null
      return { defaults, revision }
    }

    function composeDefaults(defaults, patch = {}) {
      const source = defaults !== null && typeof defaults === 'object' && !Array.isArray(defaults) ? defaults : {}
      const next = {}
      if (source.selection !== null && typeof source.selection === 'object' && !Array.isArray(source.selection)) {
        next.selection = { ...source.selection }
      }
      if (typeof source.collaboration === 'boolean') next.collaboration = source.collaboration
      if (typeof patch.collaboration === 'boolean') next.collaboration = patch.collaboration
      return next
    }

    function modelOf(defaults) {
      const selection = defaults?.selection
      if (!selection || typeof selection !== 'object') return ''
      const provider = typeof selection.provider === 'string' ? selection.provider : ''
      const model = typeof selection.model === 'string' ? selection.model : ''
      if (!model) return ''
      const base = (provider ? provider + '/' : '') + model
      return typeof selection.reasoningEffort === 'string' && selection.reasoningEffort !== '' ? base + ' · ' + selection.reasoningEffort : base
    }

    function summaryModelOf(defaults) {
      const selection = defaults?.selection
      if (!selection || typeof selection !== 'object') return ''
      const provider = typeof selection.provider === 'string' ? selection.provider : ''
      const model = typeof selection.model === 'string' ? selection.model : ''
      if (!model) return ''
      return (provider ? provider + '/' : '') + model
    }

    function collaborationOf(defaults) {
      return typeof defaults?.collaboration === 'boolean' ? defaults.collaboration : undefined
    }

    function harnessErrorText(state, t) {
      const code = state?.errorCode
      if (code === 'readonly') return t('errReadonly')
      if (code === 'conflict') return t('errConflict')
      if (code === 'invalid') return t('errInvalid')
      if (code === 'unavailable' || code === 'UNAVAILABLE' || code === 'gateway/invocation-unavailable') return t('errUnavailable')
      if (/transport failure|HTTP 404|HTTP 405/i.test(state?.error || '')) return t('errUnavailable')
      return state?.error || t('errUnavailable')
    }

    // ----- new-session defaults store (Harness RPC) -----
    function createDefaultsStore(connection) {
      let state = { status: 'idle', doc: null, error: '', errorCode: '', pending: false, notice: '' }
      const listeners = new Set()
      let loading = null
      let generation = 0
      const publish = (patch) => {
        state = { ...state, ...patch }
        for (const listener of [...listeners]) { try { listener() } catch {} }
      }
      async function rpc(method, data, signal) {
        const call = connection && connection.rpc && typeof connection.rpc.call === 'function' ? connection.rpc.call.bind(connection.rpc) : null
        if (call === null) {
          const error = new Error('connection.rpc unavailable')
          error.code = 'UNAVAILABLE'
          throw error
        }
        const result = await call(HARNESS_CHANNEL, method, data === undefined ? null : data, signal)
        if (!result || result.ok !== true) {
          const failure = new Error(result && result.error ? (result.error.message || result.error.code || 'RPC failed') : 'RPC failed')
          failure.code = result && result.error ? result.error.code : 'RPC_FAILED'
          throw failure
        }
        return result.value
      }
      async function load(options = {}) {
        const force = options === true || (options && options.force === true)
        if (loading !== null && !force) return loading
        if (!force && state.status === 'ready') return undefined
        const current = ++generation
        publish({ status: 'loading', error: '', errorCode: '' })
        loading = (async () => {
          try {
            const raw = await rpc('load', null)
            if (current !== generation) return
            const doc = normalizeHarnessDoc(raw)
            if (!doc) { publish({ status: 'invalid', error: 'unexpected Harness document shape', errorCode: 'invalid' }); return }
            publish({ status: 'ready', doc, error: '', errorCode: '' })
          } catch (error) {
            if (current === generation) publish({ status: 'unavailable', error: messageOf(error), errorCode: error?.code || '' })
          } finally {
            if (current === generation) loading = null
          }
        })()
        return loading
      }
      async function setCollaboration(enabled) {
        if (typeof enabled !== 'boolean' || state.pending) return false
        if (state.status !== 'ready' || !state.doc || state.doc.revision === null) return false
        publish({ pending: true, error: '', errorCode: '', notice: '' })
        try {
          const raw = await rpc('save-session-defaults', {
            revision: state.doc.revision,
            sessionDefaults: composeDefaults(state.doc.defaults, { collaboration: enabled }),
          })
          const doc = normalizeHarnessDoc(raw)
          if (!doc) throw new Error('unexpected Harness document shape')
          publish({ doc, pending: false, error: '', errorCode: '', notice: 'saved' })
          return true
        } catch (error) {
          publish({ pending: false, error: messageOf(error), errorCode: error?.code || '', notice: '' })
          if (error?.code === 'conflict') void load({ force: true })
          return false
        }
      }
      return {
        getSnapshot: () => state,
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
        ensureLoaded: () => (state.status === 'ready' ? Promise.resolve() : load({ force: false })),
        refresh: () => load({ force: true }),
        setCollaboration,
      }
    }

    const CSS = `
.sc-page {
  --sc-xs:4px; --sc-sm:8px; --sc-md:12px; --sc-lg:16px; --sc-xl:24px;
  --sc-primary:var(--dsw-alias-label-primary);
  --sc-secondary:var(--dsw-alias-label-secondary);
  --sc-focus:var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));
  container-type:inline-size; box-sizing:border-box; height:100%; overflow:auto;
  padding:calc(var(--dsh-frame-top-clearance,0px) + var(--sc-xl)) clamp(12px,3vw,28px) var(--sc-xl);
  background:var(--dsw-alias-bg-base); color:var(--sc-primary); font-family:var(--dsw-font-family);font-size:13px; line-height:20px;
  overflow-wrap:anywhere;
}
.sc-wrap{max-width:936px;margin-inline:auto;display:grid;gap:var(--sc-lg)}
.sc-header,.sc-section-heading,.sc-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--sc-sm) var(--sc-lg)}
.sc-header{align-items:flex-start}
.sc-header-copy,.sc-option-copy,.sc-switch-label{min-width:0}
.sc-header-copy{display:grid;gap:var(--sc-xs)}
.sc-page h1,.sc-page h2,.sc-page p,.sc-page dl,.sc-page dd{margin:0}
.sc-page h1{font-size:20px;line-height:28px;font-weight:500}
.sc-page h2{font-size:16px;line-height:24px;font-weight:500}
.sc-text,.sc-note,.sc-meta dt,.sc-option-desc,.sc-switch-state{color:var(--sc-secondary)}
.sc-session{display:flex;gap:var(--sc-xs) var(--sc-sm);align-items:baseline;flex-wrap:wrap;max-width:100%;padding:var(--sc-xs) var(--sc-sm);color:var(--sc-secondary);background:var(--dsw-alias-card-fill);border-radius:var(--dsw-radius-sm)}
.sc-session-value{color:var(--sc-primary);min-width:0;max-width:32ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sc-nav{display:flex;flex-wrap:wrap;gap:var(--sc-xs);padding-bottom:var(--sc-sm);border-bottom:0.5px solid var(--dsw-alias-border-l2)}
.sc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--sc-lg);align-items:start}
.sc-detail,.sc-wrap[data-view]:not([data-view="overview"]) .sc-features{max-width:44rem}
.sc-card{display:grid;gap:var(--sc-md);min-width:0;padding:var(--sc-lg);border:0;border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);--dsw-elevation-stroke-color:var(--dsw-alias-settings-card-stroke);box-shadow:var(--dsw-elevation-panel)}
.sc-card-intro{display:grid;gap:var(--sc-xs)}
.sc-value{font-weight:500}
.sc-value-secondary{color:var(--sc-secondary);font-weight:400}
.sc-actions{display:flex;align-items:center;gap:var(--sc-sm);flex-wrap:wrap}
.sc-btn,.sc-option,.sc-switch,.sc-nav-item{box-sizing:border-box;font:inherit;color:inherit;text-align:start;cursor:pointer}
.sc-btn,.sc-nav-item{border:0.5px solid transparent;min-height:28px;padding:var(--sc-xs) var(--sc-sm);border-radius:var(--dsw-radius-sm);background:transparent}
.sc-btn{justify-self:start;border-color:var(--dsw-alias-border-l2)}
.sc-nav-item{color:var(--sc-secondary);font-weight:500}
.sc-nav-item[aria-current="page"],.sc-option[aria-checked="true"]{color:var(--sc-primary);background:var(--dsw-alias-interactive-bg-active)}
.sc-options{display:grid;gap:var(--sc-sm)}
.sc-option{display:flex;align-items:flex-start;gap:var(--sc-sm);min-height:36px;width:100%;padding:var(--sc-sm) var(--sc-md);border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:transparent}
.sc-option-copy{display:grid;gap:2px;flex:1}
.sc-option-label,.sc-switch-label{font-weight:500}
.sc-check{display:grid;place-items:center;flex:none;width:16px;height:20px}
.sc-meta{display:grid;gap:var(--sc-sm)}
.sc-meta-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:var(--sc-sm) var(--sc-md);align-items:baseline}
.sc-meta dd{text-align:end}
.sc-switch{display:flex;align-items:center;gap:var(--sc-sm);min-height:36px;max-width:100%;width:100%;padding:var(--sc-xs) var(--sc-sm);border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent}
.sc-switch-label{flex:1}
.sc-switch-track{position:relative;flex:none;width:28px;height:16px;border-radius:999px;corner-shape:round;background:var(--dsw-alias-interactive-bg-active);box-shadow:inset 0 0 0 0.5px var(--dsw-alias-border-l3)}
.sc-switch-track::after{content:"";position:absolute;inset-block-start:3px;inset-inline-start:3px;width:10px;height:10px;border-radius:50%;corner-shape:round;background:var(--sc-secondary)}
.sc-switch[aria-checked="true"] .sc-switch-track{background:var(--dsw-alias-state-business-primary)}
.sc-switch[aria-checked="true"] .sc-switch-track::after{inset-inline-start:15px;background:var(--dsw-alias-label-on-color)}
.sc-feedback{display:flex;align-items:center;gap:var(--sc-sm) var(--sc-md);flex-wrap:wrap;padding-inline-start:var(--sc-sm);border-inline-start:2px solid var(--dsw-alias-state-error-primary)}
.sc-feedback p{flex:1 1 12rem}
.sc-status{color:var(--sc-secondary)}
.sc-empty,.sc-loading{display:grid;place-items:center;min-height:76px;color:var(--sc-secondary);text-align:center}
.sc-spinner{width:18px;height:18px;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-state-business-primary);border-radius:50%;corner-shape:round;animation:sc-spin .8s linear infinite}
.sc-skeleton{display:grid;min-height:54px;align-content:center;gap:var(--sc-xs);padding-inline:var(--sc-md);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-interactive-bg-hover)}
.sc-skeleton::before,.sc-skeleton::after{content:"";display:block;height:8px;width:33%;background:var(--dsw-alias-interactive-bg-active);border-radius:var(--dsw-radius-xs)}
.sc-skeleton::after{width:58%}
.sc-btn:focus-visible,.sc-option:focus-visible,.sc-switch:focus-visible,.sc-nav-item:focus-visible,.sc-session-value:focus-visible,.sc-section:focus-visible{outline:2px solid var(--sc-focus);outline-offset:2px}
.sc-option:disabled{cursor:default;color:var(--sc-secondary);border-style:dashed}
.sc-option[aria-disabled="true"]{cursor:default;color:var(--sc-secondary);border-style:dashed}
.sc-btn:disabled,.sc-switch:disabled{cursor:not-allowed;color:var(--sc-secondary);border-style:dashed}
.sc-switch[aria-disabled="true"]{cursor:default;color:var(--sc-secondary);border-style:dashed}
.sc-footer{color:var(--sc-secondary)}
@media(hover:hover){
  .sc-btn:hover:enabled,.sc-option:hover:enabled:not([aria-disabled="true"]),.sc-switch:hover:enabled:not([aria-disabled="true"]),.sc-nav-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
  .sc-nav-item[aria-current="page"]:hover,.sc-option[aria-checked="true"]:hover:enabled{background:var(--dsw-alias-interactive-bg-active)}
}
@container(max-width:620px){.sc-grid{grid-template-columns:minmax(0,1fr)}}
@media(hover:none){.sc-session-value{max-width:100%;white-space:normal}}
@container(max-width:420px){.sc-meta-row{grid-template-columns:minmax(0,1fr);gap:var(--sc-xs)}.sc-meta dd{text-align:start}}
@media(prefers-reduced-motion:reduce){.sc-spinner{animation:none}}
@keyframes sc-spin{to{transform:rotate(1turn)}}
`

    function selectedLabel(mode) { return MODE_LABELS[mode] || String(mode ?? '') }

    function button(label, onClick, props = {}) {
      return h('button', { type: 'button', className: 'sc-btn', onClick, ...props }, label)
    }

    function feedback(message, retry, retryLabel, key) {
      return h('div', { className: 'sc-feedback', key },
        h('p', { role: 'alert' }, message),
        retry ? button(retryLabel, retry) : null)
    }

    function loading(label, rows = 0, key) {
      return rows
        ? h('div', { key, className: 'sc-options', role: 'status', 'aria-label': label },
          Array.from({ length: rows }, (_, index) => h('span', { key: index, className: 'sc-skeleton', 'aria-hidden': true })))
        : h('div', { key, className: 'sc-loading', role: 'status', 'aria-label': label }, h('span', { className: 'sc-spinner', 'aria-hidden': true }))
    }

    function switchButton(label, checked, stateLabel, disabled, onClick, props = {}) {
      const pending = props['aria-busy'] === true
      return h('button', { ...props, type: 'button', role: 'switch', className: 'sc-switch', 'aria-checked': checked,
        'aria-label': label, disabled, 'aria-disabled': pending || undefined, onClick: () => { if (!disabled && !pending) onClick() } },
      h('span', { className: 'sc-switch-label' }, label),
      h('span', { className: 'sc-switch-state', 'aria-hidden': true }, stateLabel),
      h('span', { className: 'sc-switch-track', 'aria-hidden': true }))
    }

    function moveRadio(event) {
      const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
      const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
      if (!forward && !backward && event.key !== 'Home' && event.key !== 'End') return
      const radios = Array.from(event.currentTarget.querySelectorAll('[role="radio"]:enabled:not([aria-disabled="true"])'))
      const index = radios.indexOf(event.target)
      if (index < 0) return
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1 : (index + (forward ? 1 : -1) + radios.length) % radios.length
      if (next !== index) {
        radios[next].focus()
        if (radios[next].getAttribute('aria-checked') !== 'true') radios[next].click()
      }
    }

    function radioGroup(label, entries, disabled, selected, onSelect, focusable = disabled, describedBy) {
      const tabStop = entries.some(entry => entry.id === selected) ? selected : entries[0]?.id
      return h('div', { className: 'sc-options', role: 'radiogroup', 'aria-label': label, 'aria-disabled': focusable || undefined,
        'aria-describedby': describedBy, tabIndex: focusable ? 0 : undefined, onKeyDown: moveRadio },
      entries.map(({ id, label: name, description }) => h('button', {
        key: id, type: 'button', role: 'radio', className: 'sc-option', 'aria-checked': id === selected,
        disabled: focusable, 'aria-disabled': disabled || undefined, tabIndex: id === tabStop ? 0 : -1,
        onClick: () => { if (!disabled) onSelect(id) },
      },
      h('span', { className: 'sc-option-copy' },
        h('span', { className: 'sc-option-label' }, name),
        description ? h('span', { className: 'sc-option-desc' }, description) : null),
      h('span', { className: 'sc-check', 'aria-hidden': true }, id === selected ? (CheckGlyph ? h(CheckGlyph) : '✓') : null))))
    }

    function metaRow(key, label, value) {
      return h('div', { key, className: 'sc-meta-row' }, h('dt', null, label), h('dd', null, value))
    }

    function card(id, title, intro, body, view = id) {
      return h('section', { id: 'sc-section-' + view, tabIndex: -1, className: 'sc-card sc-section sc-' + id, 'aria-labelledby': 'sc-title-' + id },
        h('div', { className: 'sc-card-intro' },
          h('h2', { id: 'sc-title-' + id }, title),
          h('p', { className: 'sc-text' }, intro)),
        ...body)
    }

    // ----- main page -----
    function SessionControlPage(props) {
      const api = props.api
      const store = props.store
      const navigation = props.navigation
      const defaults = props.defaults
      const translate = typeof props.t === 'function' ? props.t : (typeof props.fallbackT === 'function' ? props.fallbackT : fallbackT)
      const t = (key, params) => translate(key, params).replace(/。$/u, '')
      const select = typeof props.useSessions === 'function' ? props.useSessions : (pick) => pick(api.getListSnapshot())

      const sessionId = select(currentSessionId)
      const sessionTitle = select(state => {
        const row = sessionId ? sessionRowOf(state, sessionId) : undefined
        return row ? (row.displayTitle || row.title || '') : ''
      })
      const running = select(state => resumeStateOf(state, sessionId))
      const presetId = select(state => presetOf(state, sessionId))
      const teamEnabled = select(state => teamEnabledOf(state, sessionId))
      const teamLocked = select(state => teamLockedOf(state, sessionId))
      const childSession = select(state => isSubagentSession(api.sessions, state, sessionId))
      const nav = React.useSyncExternalStore(navigation.subscribe, navigation.getSnapshot)
      const features = featureStore()
      const featureSnapshot = React.useSyncExternalStore(features.subscribe, features.getSnapshot)
      const featureOn = features.isEnabled('answerMode') !== false
      const modeSession = store.forSession(sessionId ? String(sessionId) : '')
      const modeState = React.useSyncExternalStore(modeSession.subscribe, modeSession.getSnapshot)
      const defaultsState = React.useSyncExternalStore(defaults.subscribe, defaults.getSnapshot)
      const teamService = React.useSyncExternalStore(api.teamBridge.subscribe, api.teamBridge.getSnapshot)
      const presetService = React.useSyncExternalStore(api.presetBridge.subscribe, api.presetBridge.getSnapshot)
      const [teamPending, setTeamPending] = React.useState(false)
      const [teamFeedback, setTeamFeedback] = React.useState(null)
      const [defaultsRetry, setDefaultsRetry] = React.useState(undefined)
      const [openError, setOpenError] = React.useState('')
      const [presetNames, setPresetNames] = React.useState({})

      React.useEffect(() => {
        if (!sessionId) return undefined
        void modeSession.load(true)
        const timer = setInterval(() => {
          if (typeof document === 'undefined' || !document.hidden) void modeSession.load()
        }, 3000)
        return () => clearInterval(timer)
      }, [modeSession, sessionId, running, featureOn])

      React.useEffect(() => {
        void defaults.refresh()
      }, [defaults])

      React.useEffect(() => {
        if (!presetId || !presetService || typeof presetService.list !== 'function') return undefined
        if (presetNames[presetId]) return undefined
        let cancelled = false
        Promise.resolve().then(() => presetService.list()).then(result => {
          if (cancelled || !result || result.ok !== true) return
          const presets = result.value && Array.isArray(result.value.presets) ? result.value.presets : []
          const names = {}
          for (const preset of presets) {
            if (preset && typeof preset.id === 'string' && typeof preset.name === 'string' && preset.name !== '') names[preset.id] = preset.name
          }
          setPresetNames(names)
        }).catch(() => {})
        return () => { cancelled = true }
      }, [presetId, presetService])

      React.useEffect(() => {
        if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return
        const target = document.getElementById(nav.view === 'overview' ? 'sc-section-overview' : 'sc-section-' + nav.view)
        if (!target) return
        const page = target.closest?.('.sc-page')
        if (page) page.scrollTop = 0
        if (nav.nonce > 0 && typeof target.focus === 'function') target.focus({ preventScroll: true })
      }, [nav.view, nav.nonce])

      async function chooseTeam(enabled) {
        if (teamPending || !sessionId || teamLocked !== false) return
        setTeamPending(true)
        setTeamFeedback(null)
        try {
          const result = await api.setTeamMode(sessionId, enabled)
          if (result && result.ok === true) setTeamFeedback({ sessionId, saved: true })
          else {
            const code = result && result.code
            const reason = code === 'TEAM_LEAD_REQUIRED' ? t('teamChild') : ((result && result.error) || t('teamUnknown'))
            setTeamFeedback({ sessionId, enabled, message: reason })
          }
        } catch (error) {
          setTeamFeedback({ sessionId, enabled, message: messageOf(error) })
        } finally {
          setTeamPending(false)
        }
      }

      function openRd() {
        setOpenError('')
        try {
          const result = api.openPanel(RD_PANEL_ID)
          if (!result || result.ok !== true) setOpenError(t('openRdFailed', { message: result?.error || '' }))
        } catch (error) {
          setOpenError(t('openRdFailed', { message: messageOf(error) }))
        }
      }

      async function toggleFeature(id) {
        if (typeof features.toggle !== 'function' || features.isLocked(id)) return
        try { await features.toggle(id, !features.isEnabled(id)) } catch {}
      }

      async function saveDefaultCollaboration(next) {
        if (next === undefined) return
        setDefaultsRetry(next)
        if (await defaults.setCollaboration(next)) setDefaultsRetry(undefined)
      }

      const selectedMode = modeState.modes.find(mode => mode.id === modeState.mode)
      const modeDisabled = !sessionId || !featureOn || running || modeState.saving || modeState.status !== 'ready' || modeState.canSwitch !== true
      let modeReason = ''
      if (!sessionId) modeReason = t('noSession')
      else if (!featureOn) modeReason = t('modeFeatureOff')
      else if (running) modeReason = t('modeBusy')
      else if (modeState.saving) modeReason = t('modeSaving')
      else if (modeState.status === 'idle' || modeState.status === 'loading') modeReason = t('modeLoading')
      else if (modeState.status === 'error') modeReason = modeState.error || t('modeUnavailable')
      else modeReason = modeState.error || modeState.reason || (!modeState.canSwitch && selectedMode ? selectedMode.description : '')
      const modeTitleText = selectedMode ? t('modeCurrent', { mode: selectedMode.label }) : ''
      const modeLoading = Boolean(sessionId && featureOn && (modeState.status === 'idle' || modeState.status === 'loading'))
      const modeError = Boolean(sessionId && featureOn && modeState.status === 'error')

      const teamActionable = Boolean(sessionId) && !childSession && teamLocked === false && typeof teamEnabled === 'boolean' && teamService && typeof teamService.setEnabled === 'function'
      let teamReason = ''
      if (!sessionId) teamReason = t('noSession')
      else if (childSession) teamReason = t('teamChild')
      else if (teamLocked === true) teamReason = t('teamLocked')
      else if (teamLocked === null) teamReason = t('teamLockUnknown')
      else if (typeof teamEnabled !== 'boolean') teamReason = t('teamUnknown')
      else if (!teamService || typeof teamService.setEnabled !== 'function') teamReason = t('teamNoApi')
      else if (teamPending) teamReason = t('teamBusy')

      const presetName = presetId ? (presetNames[presetId] || presetId) : ''
      const presetText = presetId
        ? t('presetCurrent', { preset: presetName === presetId ? presetId : presetName + '（' + presetId + '）' })
        : t('presetUnknown')

      const defaultsView = defaultsState
      const defaultsDoc = defaultsView.doc
      const defaultModel = defaultsDoc ? (modelOf(defaultsDoc.defaults) || t('defaultsModelUnset')) : ''
      const defaultCollab = defaultsDoc ? collaborationOf(defaultsDoc.defaults) : undefined
      const defaultCollabText = defaultCollab === true ? t('defaultsCollabTeam') : defaultCollab === false ? t('defaultsCollabSingle') : t('defaultsCollabUnset')

      const title = sessionTitle || sessionId || t('noSessionShort')
      const sessionValue = h('span', { className: 'sc-session-value', tabIndex: Tooltip && sessionId ? 0 : undefined }, title)
      const sessionChip = h('div', { className: 'sc-session' },
        h('span', null, t('sessionLabel')),
        Tooltip && sessionId
          ? h(Tooltip, { label: title === sessionId ? title : title + '\n' + sessionId, side: 'bottom', delayMs: 250, maxWidth: 300 }, sessionValue)
          : sessionValue)
      const header = h('header', { id: 'sc-section-overview', tabIndex: -1, className: 'sc-header sc-section' },
        h('div', { className: 'sc-header-copy' }, h('h1', null, t('title')), h('p', { className: 'sc-text' }, t('subtitle'))),
        sessionChip)
      const navLabels = [t('overview'), t('modeTitle'), t('teamTitle'), t('defaultsTitle')]
      const navBar = h('nav', { className: 'sc-nav', 'aria-label': t('panelName') }, NAV_VIEWS.map((view, index) =>
        h('button', { key: view, className: 'sc-nav-item', type: 'button', 'aria-current': view === nav.view ? 'page' : undefined,
          onClick: () => navigation.show(view) }, navLabels[index])))

      const presetCard = card('preset', t('presetTitle'), t('presetIntro'), [
        h('div', { className: 'sc-actions' },
          h('span', { className: 'sc-value', 'data-current-preset': presetId || '' }, presetText),
          presetId === 'standard' ? h('span', { className: 'sc-value-secondary' }, t('presetStandard')) : null),
        h('p', { className: 'sc-note' }, t('presetReadOnly')),
        button(t('openRd'), openRd),
        openError ? feedback(openError, openRd, t('retry')) : null,
      ])

      const modeStatus = [featureOn ? modeTitleText : '', modeLoading || (modeError && !running) ? '' : modeReason].filter(Boolean).join(' · ').replace(/。$/u, '')
      const modeOptions = sessionId && (!modeLoading || selectedMode)
        ? radioGroup(t('modeTitle'), modeState.modes, modeDisabled, modeState.mode, id => { void modeSession.select(id) },
          modeDisabled && !modeState.saving, modeStatus ? 'sc-mode-status' : undefined)
        : null
      const modeCard = card('mode', t('modeTitle'), t('modeIntro'), [
        !sessionId ? h('p', { className: 'sc-empty' }, t('noSession')) : null,
        modeOptions,
        modeStatus && sessionId ? h('p', { className: 'sc-status', id: 'sc-mode-status', role: 'status' }, modeStatus) : null,
        modeLoading ? loading(t('modeLoading'), selectedMode ? 0 : 2) : null,
        modeError ? feedback((modeState.error || t('modeUnavailable')).replace(/。$/u, ''), () => { void modeSession.load(true) }, t('retry')) : null,
        h('p', { className: 'sc-note' }, t('modeComposerNote')),
      ], 'answer-mode')

      const teamEntries = [
        { id: 'single', label: t('teamSingle'), description: t('teamSingleDesc') },
        { id: 'team', label: t('teamTeam'), description: t('teamTeamDesc') },
      ]
      const teamSelection = teamEnabled === true ? 'team' : teamEnabled === false ? 'single' : null
      const teamMessage = teamFeedback?.sessionId === sessionId ? teamFeedback : null
      const teamCard = card('team', t('teamTitle'), t('teamIntro'), [
        sessionId ? radioGroup(t('teamTitle'), teamEntries, teamPending || !teamActionable, teamSelection,
          id => { if (!teamPending && teamActionable) void chooseTeam(id === 'team') },
          !teamActionable, teamReason ? 'sc-team-status' : undefined) : null,
        teamReason ? h('p', { className: sessionId ? 'sc-status' : 'sc-empty', id: 'sc-team-status', role: 'status' }, teamReason) : null,
        teamMessage?.message ? feedback(t('teamFailed', { message: teamMessage.message }),
          teamActionable && !teamPending ? () => { void chooseTeam(teamMessage.enabled) } : null, t('retry')) : null,
        teamMessage?.saved ? h('p', { className: 'sc-status', role: 'status' }, t('teamSaved')) : null,
        h('p', { className: 'sc-note' }, t('teamNote')),
      ])

      const defaultsLoading = defaultsView.status === 'idle' || defaultsView.status === 'loading'
      const refreshDefaults = () => { void defaults.refresh() }
      const defaultReady = defaultsView.status === 'ready'
      const defaultChecked = defaultCollab === true
      const defaultsCard = card('defaults', t('defaultsTitle'), t('defaultsIntro'), [
        defaultsDoc ? h('dl', { className: 'sc-meta' },
          metaRow('model', t('defaultsModel'), defaultModel),
          metaRow('collab', t('defaultsCollab'), defaultCollabText)) : null,
        defaultsDoc && defaultsDoc.revision === null ? h('p', { className: 'sc-note' }, t('defaultsReadOnly')) : null,
        defaultsDoc && defaultsDoc.revision !== null ? switchButton(t('defaultsCollabToggle'), defaultChecked,
          defaultChecked ? t('featureOn') : t('featureOff'), !defaultReady,
          () => { void saveDefaultCollaboration(!defaultChecked) }, { 'aria-busy': defaultsView.pending || undefined }) : null,
        defaultsLoading ? loading(t('defaultsLoading')) : null,
        defaultsView.notice === 'saved' && !defaultsLoading && !defaultsView.error ? h('p', { className: 'sc-status', role: 'status' }, t('defaultsSaved')) : null,
        defaultsView.error ? feedback(t(defaultReady ? 'defaultsSaveFailed' : 'defaultsUnavailable', { message: harnessErrorText(defaultsView, t) }),
          defaultReady && defaultsRetry !== undefined ? () => { void saveDefaultCollaboration(defaultsRetry) } : refreshDefaults, t('retry')) : null,
        button(t('refresh'), refreshDefaults, { disabled: defaultsLoading || defaultsView.pending }),
      ])

      const refreshFeatures = () => { void features.refresh?.() }
      const featurePending = featureSnapshot.pending?.answerMode === true
      const featureLocked = features.isLocked('answerMode')
      const featureLoading = featureSnapshot.status === 'loading' || featureSnapshot.status === 'idle'
      const featureInitial = featureLoading && !featureSnapshot.features?.length
      const featureSaveError = featureSnapshot.errorOperation === 'save'
      const featureReadError = featureSnapshot.features?.length ? 'featuresRefreshFailed' : 'featuresUnavailable'
      const featureStrip = card('features', t('featuresTitle'), t('featuresIntro'), [
        featureInitial ? loading(t('featuresLoading'), 1) : switchButton(t('featureAnswerMode'), featureOn, featureOn ? t('featureOn') : t('featureOff'),
          featureLocked || featureLoading, () => { void toggleFeature('answerMode') },
          { 'data-feature': 'answerMode', 'aria-busy': featurePending || featureLoading || undefined }),
        featureLocked ? h('p', { className: 'sc-note' }, t('featureLocked')) : null,
        featureSnapshot.error ? feedback(featureSaveError ? featureSnapshot.error.replace(/。$/u, '')
          : t(featureReadError) + '（' + featureSnapshot.error.replace(/。$/u, '') + '）',
          featureSaveError && !featureLocked && !featurePending ? () => { void toggleFeature('answerMode') } : refreshFeatures, t('retry')) : null,
      ])

      const detail = { 'answer-mode': modeCard, team: teamCard, defaults: defaultsCard }[nav.view]
      return h('div', { className: 'sc-page' },
        h('style', null, CSS + (tooltip ? tooltip.CSS : '')),
        h('div', { className: 'sc-wrap', 'data-view': nav.view },
          header,
          navBar,
          detail ? h('div', { className: 'sc-detail', key: nav.view }, detail)
            : h('div', { className: 'sc-grid', key: 'overview' }, presetCard, modeCard, defaultsCard, teamCard),
          featureStrip,
          h('p', { className: 'sc-footer' }, t('footerNote'))))
    }

    // ----- plugin -----
    function apply(ctx) {
      const navigation = createNavigationStore()
      const teamBridge = createValueBridge()
      const presetBridge = createValueBridge()
      const slots = ctx.slots ?? (typeof ctx.get === 'function' ? ctx.get('slots') : undefined)
      const locale = typeof ctx.get === 'function' ? ctx.get('locale') : ctx.locale
      const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : ctx.sessions
      const connection = typeof ctx.get === 'function' ? ctx.get('connection') : ctx.connection
      const layout = typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout
      const defaults = createDefaultsStore(connection)
      void defaults.ensureLoaded()

      let t = makeT(STRINGS.zh)
      try {
        if (locale && typeof locale.register === 'function') {
          const registerLocale = () => locale.register(NS, STRINGS)
          if (typeof ctx.effect === 'function') ctx.effect(registerLocale, 'session-control: locale')
          else registerLocale()
        }
        if (locale && typeof locale.bind === 'function') {
          const bound = locale.bind(NS)
          if (typeof bound === 'function') t = bound
        }
      } catch {}

      function getAnswerStore() {
        if (!shared.answerModeStore && typeof shared.createAnswerModeStore === 'function') shared.answerModeStore = shared.createAnswerModeStore()
        return shared.answerModeStore
      }

      function openPanel(panelId) {
        if (!layout || typeof layout.selectPanel !== 'function') return { ok: false, error: 'layout service unavailable' }
        try { layout.selectPanel(panelId); return { ok: true } } catch (error) { return { ok: false, error: messageOf(error) } }
      }

      function openView(view) {
        const next = normalizeView(view)
        navigation.show(next)
        const opened = openPanel(PANEL_ID)
        return opened.ok === true
      }

      async function setTeamMode(sessionId, enabled) {
        const service = teamBridge.getSnapshot()
        if (!service || typeof service.setEnabled !== 'function') return { ok: false, error: t('teamNoApi'), code: 'TEAM_API_UNAVAILABLE' }
        try {
          const response = await service.setEnabled(sessionId, enabled)
          if (response && response.ok === true) return { ok: true }
          return {
            ok: false,
            code: response && response.error ? response.error.code : undefined,
            error: response && response.error ? (response.error.message || response.error.code || '') : '',
          }
        } catch (error) { return { ok: false, error: messageOf(error), code: error?.code } }
      }

      const api = {
        sessions,
        teamBridge,
        presetBridge,
        setTeamMode,
        openPanel,
        getListSnapshot: () => { try { return sessions && sessions.list ? sessions.list.getSnapshot() : null } catch { return null } },
      }

      if (typeof ctx.inject === 'function') {
        ctx.inject(['remote', 'remote:agentTeams'], (scope) => {
          const service = scope.remote && scope.remote.agentTeams ? scope.remote.agentTeams : null
          teamBridge.set(service)
          return () => { if (teamBridge.getSnapshot() === service) teamBridge.set(null) }
        })
        ctx.inject(['remote', 'remote:agentPresets'], (scope) => {
          const service = scope.remote && scope.remote.agentPresets ? scope.remote.agentPresets : null
          presetBridge.set(service)
          return () => { if (presetBridge.getSnapshot() === service) presetBridge.set(null) }
        })
      }

      function summary() {
        try {
          const list = api.getListSnapshot()
          const sessionId = currentSessionId(list)
          const features = featureStore()
          const available = features.isEnabled('answerMode') !== false
          const out = { headline: '', answerModeAvailable: available }
          let currentMode = null
          const modeStore = shared.answerModeStore
          if (sessionId && modeStore) {
            const modeSession = modeStore.forSession(sessionId)
            const snapshot = modeSession.getSnapshot()
            if (snapshot && snapshot.status === 'ready' && typeof snapshot.mode === 'string') currentMode = snapshot.mode
            if (snapshot && snapshot.status === 'idle') void modeSession.load()
          }
          if (currentMode) out.answerModeCurrent = currentMode
          const team = sessionId ? teamEnabledOf(list, sessionId) : null
          if (typeof team === 'boolean') out.teamEnabled = team
          const hs = defaults.getSnapshot()
          if (hs.status === 'ready' && hs.doc) {
            const model = summaryModelOf(hs.doc.defaults)
            if (model) out.defaultModel = model
            const collab = collaborationOf(hs.doc.defaults)
            if (typeof collab === 'boolean') out.defaultCollaboration = collab ? 'team' : 'single'
          }
          const parts = []
          if (currentMode) parts.push('回答模式 ' + selectedLabel(currentMode))
          if (typeof team === 'boolean') parts.push(team ? '团队协作' : '单智能体')
          if (out.defaultCollaboration) parts.push('新会话默认 ' + (out.defaultCollaboration === 'team' ? '团队协作' : '单智能体'))
          out.headline = parts.length > 0 ? parts.join(' · ') : (available ? '回答模式可用' : '回答模式已关闭')
          return out
        } catch { return { headline: '会话控制' } }
      }

      if (typeof ctx.inject === 'function') {
        ctx.inject(['dshWorkbenchSummaries'], (scope) => {
          const service = scope.dshWorkbenchSummaries
          if (!service || typeof service.register !== 'function') return undefined
          const off = service.register(PANEL_ID, summary)
          return typeof off === 'function' ? () => off() : undefined
        })
      }

      try {
        if (typeof ctx.provide === 'function') ctx.provide('sessionControlNavigation', { open: openView })
      } catch {}

      if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') return
      const tolerant = (register) => {
        try { return register() } catch (error) {
          if (/already has/u.test(String(error && error.message))) return () => {}
          throw error
        }
      }

      slots.inject('sidebar.panellist', () => {
        let dispose = null
        const sync = () => {
          const managed = typeof window !== 'undefined' && window.__DSH_WORKBENCH_ACTIVE__ === true
          if (managed) {
            if (dispose) { try { dispose() } catch {} dispose = null }
          } else if (dispose === null) {
            dispose = tolerant(() => slots.register({
              name: 'sidebar.panellist', id: PANEL_ID, order: 24, locale: NS,
              label: () => { try { return t('panelName') } catch { return STRINGS.zh.panelName } },
            }, PanelIcon))
          }
        }
        const onPresence = () => sync()
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('dsh-workbench:presence', onPresence)
        sync()
        return () => {
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('dsh-workbench:presence', onPresence)
          if (dispose) { try { dispose() } catch {} dispose = null }
        }
      })

      slots.inject('main', () => tolerant(() => slots.register({
        name: 'main', key: PANEL_ID, locale: NS,
        inject: () => ({ api, navigation, store: getAnswerStore(), defaults, fallbackT: makeT(STRINGS.zh) }),
      }, SessionControlPage)))
    }

    function PanelIcon(props) {
      const size = props && props.size ? props.size : 18
      const stroke = { stroke: 'currentColor', strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, className: 'sc-panel-icon' },
        h('path', { d: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1', ...stroke }),
        h('circle', { cx: 15, cy: 7, r: 2, ...stroke }),
        h('circle', { cx: 9, cy: 12, r: 2, ...stroke }),
        h('circle', { cx: 17, cy: 17, r: 2, ...stroke }))
    }

    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'connection'],
      __test: {
        STRINGS, CSS, NS, PANEL_ID, RD_PANEL_ID, FEATURE_STORE_KEY, NAV_VIEWS,
        makeT, normalizeView, createNavigationStore, createValueBridge, createDefaultsStore,
        currentSessionId, presetOf, teamEnabledOf, teamLockedOf, isSubagentSession, resumeStateOf,
        normalizeHarnessDoc, composeDefaults, modelOf, summaryModelOf, collaborationOf, harnessErrorText,
        SessionControlPage, PanelIcon, featureStore,
      },
      apply,
    }
  },
})
