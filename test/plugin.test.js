import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ANSWER_MODE_SERVICE, apply, Config, inject, name } from '../index.js'
import { FEATURES, FEATURES_PATH, createFeatureGate } from '../src/features.js'
import { createModeController, MODE_PATH } from '../src/answer-mode/index.js'

const ADMITTED = { signal: new AbortController().signal }

function hostHarness(options = {}) {
  const routes = new Map()
  const guards = []
  const sections = []
  const events = new Map()
  const agents = new Map()
  const disposers = []
  const registeredSkills = new Map()
  const provided = {}
  const skills = options.skills === undefined
    ? {
        register(definition) {
          registeredSkills.set(definition.name, definition)
          return () => { if (registeredSkills.get(definition.name) === definition) registeredSkills.delete(definition.name) }
        },
      }
    : options.skills
  const toolDefinitions = ['run_code', 'read', 'write'].map(n => ({ name: n }))
  const tools = {
    getAll: () => [toolDefinitions[0]],
    guard(fn) { guards.push(fn); return () => {} },
    setRoot(root) {
      root.include({ getAll: () => toolDefinitions.slice(1), get: n => toolDefinitions.find(t => t.name === n) })
      return () => {}
    },
  }
  const base = {
    tools,
    systemPrompt: { section(value) { sections.push(value); return () => {} } },
    webServer: { register(route) { routes.set(route.path, route); return () => {} } },
    skills,
    agents: { get: id => agents.get(id), list: () => [...agents.values()] },
    ...(options.services ?? {}),
  }
  if (options.configEditor !== undefined) base.configEditor = options.configEditor
  const ctx = {
    get: n => base[n],
    ...(options.withoutProvide === true ? {} : {
      provide(name, value) {
        provided[name] = value
        return () => { if (provided[name] === value) delete provided[name] }
      },
    }),
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
    on(event, fn) { events.set(event, fn); return () => {} },
    logger: { info() {}, warn() {}, error() {} },
    ...(options.configEditor === undefined ? {} : { fiber: { entry: { id: 'session-control' } } }),
  }
  if (options.withInject !== false) ctx.inject = (_deps, callback) => callback(ctx)
  apply(ctx, options.config ?? {})
  return { base, ctx, routes, guards, sections, events, agents, disposers, registeredSkills, provided }
}

function makeResponse() {
  return {
    statusCode: 0, headers: {}, text: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    end(v) { this.text = v ?? '' },
  }
}

async function call(route, method, body, peer = ADMITTED, url = route.path) {
  const res = makeResponse()
  const req = {
    method, url,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body }),
  }
  await route.handler(req, res, peer)
  return { ...res, json: res.text ? JSON.parse(res.text) : undefined }
}

test('manifest exports: loader name, inject and a config accepting old features plus answerMode', () => {
  assert.equal(name, 'session-control')
  assert.equal(ANSWER_MODE_SERVICE, 'answerMode')
  assert.deepEqual(inject, ['webServer'])
  assert.deepEqual(Config({}), {})
  const out = Config({ features: { answerMode: false, grilling: false, voice: true }, answerMode: { note: 1 } })
  assert.deepEqual(out, { features: { answerMode: false, grilling: false, voice: true }, answerMode: { note: 1 } })
  assert.deepEqual(Config({ features: { answerMode: 'false' } }), { features: { answerMode: 'false' } })
})

test('apply mounts the preserved mode route, the feature route and guard without prompt registration or skills', async () => {
  const h = hostHarness()
  assert.ok(h.routes.get('/assist-suite/answer-mode'))
  assert.ok(h.routes.get(FEATURES_PATH))
  assert.equal(h.routes.has(MODE_PATH), true)
  assert.equal(h.guards.length, 1)
  assert.equal(h.sections.length, 0)
  assert.equal(typeof h.provided.answerMode?.effectiveMode, 'function')
  assert.equal(Object.isFrozen(h.provided.answerMode), true)
  assert.equal(h.registeredSkills.size, 0, 'no runtime skills are registered anymore')

  const initial = await call(h.routes.get(FEATURES_PATH), 'GET')
  assert.equal(initial.statusCode, 200)
  assert.equal(initial.headers['cache-control'], 'no-store')
  assert.deepEqual(initial.json.data.features.map(f => [f.id, f.enabled]), [['answerMode', true]])
  assert.deepEqual(initial.json.data.catalog.map(f => f.id), ['answerMode'])
  assert.equal(initial.json.data.persisted, true)
  assert.equal(FEATURES.length, 1)
})

test('toggling the feature switch persists only the feature keys', async () => {
  const edits = []
  const configEditor = {
    async edit(entry, project) {
      const current = { features: { voice: true, answerMode: true, grilling: true }, answerMode: { keep: 1 } }
      edits.push({ entry, value: project(current) })
    },
  }
  const h = hostHarness({ configEditor })
  assert.equal(h.registeredSkills.size, 0)

  const off = await call(h.routes.get(FEATURES_PATH), 'POST', { id: 'answerMode', enabled: false })
  assert.equal(off.statusCode, 200)
  assert.equal(off.json.data.features.find(f => f.id === 'answerMode').enabled, false)
  assert.equal(off.json.data.persisted, true)
  assert.equal(h.registeredSkills.size, 0)
  assert.equal(edits.length, 1)
  assert.deepEqual(edits[0].entry, { id: 'session-control' })
  assert.equal(edits[0].value.features.voice, true)
  assert.equal(edits[0].value.features.answerMode, false)
  assert.equal(edits[0].value.features.grilling, true, 'legacy keys outside the catalog are written back untouched')
  assert.deepEqual(edits[0].value.answerMode, { keep: 1 })

  const on = await call(h.routes.get(FEATURES_PATH), 'POST', { id: 'answerMode', enabled: true })
  assert.equal(on.statusCode, 200)
  assert.equal(on.json.data.features.find(f => f.id === 'answerMode').enabled, true)
})

test('the host applies without ctx.inject and still mounts the mode route', () => {
  const h = hostHarness({ withInject: false })
  assert.ok(h.routes.get('/assist-suite/answer-mode'))
})

test('the host applies without ctx.provide and still mounts the mode route and guard', () => {
  const h = hostHarness({ withoutProvide: true })
  assert.ok(h.routes.get('/assist-suite/answer-mode'))
  assert.equal(h.guards.length, 1)
  assert.equal(h.provided.answerMode, undefined)
})

test('the host applies without a systemPrompt service and registers no prompt section', () => {
  const h = hostHarness({ services: { systemPrompt: undefined } })
  assert.ok(h.routes.get('/assist-suite/answer-mode'))
  assert.equal(h.guards.length, 1)
  assert.equal(h.sections.length, 0)
  assert.equal(typeof h.provided.answerMode?.effectiveMode, 'function')
})

test('feature route rejects bad method, invalid body and unauthenticated peers', async () => {
  const h = hostHarness({ services: { connection: { requestRejection: () => 403 } } })
  const route = h.routes.get(FEATURES_PATH)
  const denied = await call(route, 'GET', undefined, null)
  assert.equal(denied.statusCode, 403)
  assert.equal(denied.json.error.code, 'forbidden')
  const method = await call(route, 'DELETE')
  assert.equal(method.statusCode, 405)
  const unknown = await call(route, 'POST', { id: 'voice', enabled: true })
  assert.equal(unknown.statusCode, 400)
  assert.equal(unknown.json.error.code, 'UNKNOWN_FEATURE')
  const type = await call(route, 'POST', { id: 'answerMode', enabled: 'no' })
  assert.equal(type.statusCode, 400)
  assert.equal(type.json.error.code, 'INVALID_BODY')
})

test('createFeatureGate reads booleans and string forms, ignores unknown keys, and notifies subscribers', () => {
  const gate = createFeatureGate({ answerMode: false, grilling: 'off', extra: false })
  assert.equal(gate('answerMode'), false)
  assert.equal(gate.has('grilling'), false, 'grilling is no longer a known switch')
  assert.equal(gate.has('extra'), false)
  assert.equal(gate('extra'), true, 'unknown ids keep the old gate behavior (on)')
  assert.deepEqual(gate.values(), { answerMode: false })
  const seen = []
  const off = gate.subscribe((id, enabled, requested) => seen.push([id, enabled, requested]))
  assert.equal(gate.set('answerMode', true), true)
  assert.equal(gate.set('answerMode', true), false)
  assert.equal(gate.set('extra', true), false)
  off()
  gate.set('answerMode', false)
  assert.deepEqual(seen, [['answerMode', true, true]])
  assert.equal(createFeatureGate({ answerMode: '0' })('answerMode'), false)
  assert.equal(createFeatureGate({})('answerMode'), true)
})

test('answer mode honours features.answerMode off and becomes switchable again after the gate flips', () => {
  const guards = []
  const sections = []
  const agent = { session: { id: 'gate-session', header: {} }, status: 'idle', ctx: {} }
  const ctx = {
    get(n) {
      if (n === 'tools') return { guard(fn) { guards.push(fn); return () => {} } }
      if (n === 'systemPrompt') return { section(s) { sections.push(s); return () => {} } }
      if (n === 'agents') return { get: () => agent, list: () => [agent] }
      return undefined
    },
    effect(fn) { const d = fn(); return typeof d === 'function' ? () => {} : undefined },
    on() { return () => {} },
  }
  const gate = createFeatureGate({ answerMode: false })
  const controller = createModeController(ctx, { gate })
  const offView = controller.view(agent)
  assert.equal(offView.mode, 'agent')
  assert.equal(offView.canSwitch, false)
  assert.match(offView.reason, /关闭/)
  gate.set('answerMode', true)
  assert.equal(controller.view(agent).canSwitch, true)
  assert.equal(sections.length, 0)
})
