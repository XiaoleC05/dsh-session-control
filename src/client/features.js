/**
 * 会话控制 — 功能开关（合并客户端里的一个 surface）。
 * 与新宿主路由 /session-control/features 对应；共享 key 换成了
 * __SESSION_CONTROL_FEATURES__，不读取 assist-suite 的旧 key。
 */
window.__ModuleLoader__.load({
  id: '@local/session-control-features',
  factory(require) {
    const React = require('react')
    const PATH = '/session-control/features'
    const SHARED_KEY = '__SESSION_CONTROL_FEATURES__'

    const EMPTY = Object.freeze({ status: 'idle', error: '', errorOperation: '', features: [], catalog: [], persisted: true, pending: {} })

    function createFeatureStore(fetchImpl) {
      const request = typeof fetchImpl === 'function' ? fetchImpl : (...args) => fetch(...args)
      let state = EMPTY
      let loading = null
      const listeners = new Set()

      const emit = () => { for (const listener of [...listeners]) listener() }
      const set = (patch) => { state = { ...state, ...patch }; emit() }

      async function call(method, body) {
        const response = await request(PATH, {
          method,
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        })
        let payload = null
        try { payload = await response.json() } catch { payload = null }
        if (!response.ok || payload === null || payload.ok !== true) {
          const message = payload?.error?.message
          const operation = method === 'GET' ? '读取' : '保存'
          const error = new Error(typeof message === 'string' && message ? message : '功能开关' + operation + '失败（HTTP ' + response.status + '）')
          error.code = payload?.error?.code ?? 'HTTP_' + response.status
          throw error
        }
        return payload.data
      }

      function apply(data) {
        const source = data !== null && typeof data === 'object' ? data : {}
        return {
          status: 'ready',
          error: '',
          errorOperation: '',
          features: Array.isArray(source.features) ? source.features : [],
          catalog: Array.isArray(source.catalog) ? source.catalog : [],
          persisted: source.persisted !== false,
        }
      }

      async function load(force) {
        if (!force && (state.status === 'ready' || state.status === 'loading')) return
        if (loading !== null) return loading
        set({ status: 'loading', error: '', errorOperation: '' })
        loading = (async () => {
          try {
            set(apply(await call('GET')))
          } catch (error) {
            set({ status: 'error', errorOperation: 'load', error: error instanceof Error ? error.message : String(error) })
          } finally {
            loading = null
          }
        })()
        return loading
      }

      function isEnabled(id) {
        const feature = state.features.find((entry) => entry !== null && typeof entry === 'object' && entry.id === id)
        // Unknown means on: a failed or not-yet-loaded read must not hide a working button.
        return feature === undefined ? true : feature.enabled !== false
      }

      function isLocked(id) {
        const feature = state.features.find((entry) => entry !== null && typeof entry === 'object' && entry.id === id)
        return feature !== undefined && feature.locked === true
      }

      /** Flip one switch: local first, then the host. A failure restores the previous state. */
      async function toggle(id, enabled) {
        const next = enabled === true
        const previous = state.features
        if (isLocked(id)) return { ok: false, error: '该功能已在 profile 配置中关闭' }
        set({
          features: previous.map((entry) => (entry !== null && typeof entry === 'object' && entry.id === id ? { ...entry, enabled: next } : entry)),
          pending: { ...state.pending, [id]: true },
          error: '',
          errorOperation: '',
        })
        try {
          const data = await call('POST', { id, enabled: next })
          const pending = { ...state.pending }
          delete pending[id]
          set({ ...apply(data), pending })
          return { ok: true, warning: typeof data.warning === 'string' ? data.warning : '' }
        } catch (error) {
          const pending = { ...state.pending }
          delete pending[id]
          set({ features: previous, pending, errorOperation: 'save', error: error instanceof Error ? error.message : String(error) })
          return { ok: false, error: error instanceof Error ? error.message : String(error) }
        }
      }

      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        ensureLoaded: () => load(false),
        refresh: () => load(true),
        isEnabled,
        isLocked,
        toggle,
      }
    }

    /** A store for a surface loaded on its own (tests, a partial bundle): everything reads as on. */
    function inertStore() {
      return {
        getSnapshot: () => EMPTY,
        subscribe: () => () => {},
        ensureLoaded: () => Promise.resolve(),
        refresh: () => Promise.resolve(),
        isEnabled: () => true,
        isLocked: () => false,
        toggle: async () => ({ ok: false, error: '功能开关不可用' }),
      }
    }

    const scope = typeof window !== 'undefined' ? window : globalThis
    if (scope[SHARED_KEY] === undefined || scope[SHARED_KEY] === null) scope[SHARED_KEY] = createFeatureStore()

    /** The shared store, or an inert one when this surface runs without it. */
    function featureStore() {
      const store = scope[SHARED_KEY]
      return store !== undefined && store !== null && typeof store.getSnapshot === 'function' ? store : inertStore()
    }

    /** Subscribe a component to the switches. */
    function useFeatures() {
      const store = featureStore()
      const snapshot = typeof React.useSyncExternalStore === 'function'
        ? React.useSyncExternalStore(store.subscribe, store.getSnapshot)
        : store.getSnapshot()
      return { snapshot, isEnabled: store.isEnabled, isLocked: store.isLocked, toggle: store.toggle, refresh: store.refresh }
    }

    return {
      inject: [],
      __test: { createFeatureStore, inertStore, featureStore, useFeatures, SHARED_KEY, PATH },
      apply() {
        featureStore().ensureLoaded()
        return undefined
      },
    }
  },
})
