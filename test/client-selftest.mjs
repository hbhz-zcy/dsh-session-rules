/**
 * Self-test for the dsh-session-rules browser half. Runs with plain Node:
 *
 *   node test/client-selftest.mjs
 *
 * The client bundle is a classic script that registers a factory on
 * `window.__ModuleLoader__`; this test provides that global, materializes the
 * factory with a fake module table, and drives `apply` against small fake client
 * services. It does not render React components.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const packageJson = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'))
const packageName = packageJson.name

let registered
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      registered = definition
    },
  },
}
globalThis.document = {
  createElement: () => ({ dataset: {}, textContent: '', remove() {} }),
  head: { appendChild() {} },
}

await import('../lib/client.js')

let passed = 0
const failures = []

async function test(title, fn) {
  try {
    await fn()
    passed += 1
    console.log(`ok - ${title}`)
  } catch (error) {
    failures.push({ title, error })
    console.error(`not ok - ${title}`)
    console.error(error)
  }
}

/** Build one fake browser context plus the resources the plugin registers. */
function createHarness({ source = `link:C:\\Users\\computer\\.dsh\\plugins\\${packageName}`, openOk = true } = {}) {
  const disposers = []
  const columns = []
  const registrations = []
  const dictionaries = []
  const opened = []
  const ctx = {
    effect(callback) {
      const dispose = callback()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    locale: {
      register(ns, dicts) {
        dictionaries.push({ ns, dicts })
      },
      bind() {
        return (key) => key
      },
    },
    remote: {
      pluginManager: {
        async listBundles() {
          return { ok: true, value: [{ name: packageName, source }] }
        },
      },
      desktopFiles: {
        async open(request) {
          opened.push(request)
          return openOk ? { ok: true } : { ok: false, error: { code: 'desktop/open-failed', message: 'refused' } }
        },
      },
    },
    slots: {
      inject(name, register) {
        columns.push(name)
        register()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  return {
    ctx,
    registrations,
    dictionaries,
    columns,
    opened,
    dispose() {
      for (const dispose of disposers) dispose()
    },
  }
}

/** Materialize one plugin instance against a fresh context. */
function mount(options) {
  const harness = createHarness(options)
  const plugin = registered.factory((name) => {
    if (name === 'react') {
      return {
        createElement: () => null,
        useState: () => [undefined, () => {}],
        useEffect: () => {},
      }
    }
    throw new Error(`unexpected require ${name}`)
  })
  plugin.apply(harness.ctx)
  return { harness, plugin }
}

await test('registers the module under the package name and exposes the plugin shape', () => {
  assert.ok(registered, 'window.__ModuleLoader__.load was called')
  assert.equal(registered.id, packageName)
  const plugin = registered.factory(() => ({}))
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'remote', 'remote.pluginManager', 'remote.desktopFiles'])
  assert.equal(typeof plugin.apply, 'function')
})

await test('registers dictionaries and the bundle page block', () => {
  const { harness } = mount()
  assert.ok(harness.dictionaries.some((entry) => entry.ns === 'sessionRulesUi' && entry.dicts.zh && entry.dicts.en))
  assert.ok(harness.columns.includes('plugins.bundle.config'))
  const registration = harness.registrations.find((entry) => entry.options.name === 'plugins.bundle.config')
  assert.ok(registration)
  assert.equal(registration.options.key, packageName)
  assert.equal(registration.options.locale, 'sessionRulesUi')
  const face = registration.options.inject()
  assert.equal(typeof face.t, 'function')
  assert.equal(typeof face.openDoc, 'function')
  harness.dispose()
})

await test('the summary view renders the one-liner', () => {
  const { harness } = mount()
  const registration = harness.registrations.find((entry) => entry.options.name === 'plugins.bundle.config')
  const face = registration.options.inject()
  assert.equal(registration.component({ view: 'summary', t: face.t }), 'summary')
  harness.dispose()
})

await test('opens the core rules document through the Host', async () => {
  const { harness } = mount()
  const registration = harness.registrations.find((entry) => entry.options.name === 'plugins.bundle.config')
  const face = registration.options.inject()
  const result = await face.openDoc('rules.md')
  assert.equal(result.ok, true)
  assert.equal(harness.opened.length, 1)
  assert.match(harness.opened[0].path, new RegExp(`${packageName}\\\\rules\\.md$`))
  harness.dispose()
})

await test('reports a Host refusal instead of claiming success', async () => {
  const { harness } = mount({ openOk: false })
  const registration = harness.registrations.find((entry) => entry.options.name === 'plugins.bundle.config')
  const face = registration.options.inject()
  const result = await face.openDoc('README.md')
  assert.equal(result.ok, false)
  assert.equal(result.message, 'refused')
  harness.dispose()
})

if (failures.length > 0) {
  console.error(`\n${passed} passed, ${failures.length} failed`)
  process.exitCode = 1
} else {
  console.log(`\n${passed} passed, 0 failed`)
}
