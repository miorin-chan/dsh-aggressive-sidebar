import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { apply } from '../index.js'
import { ENTRY_ID, OPENING_MODES, PACKAGE_NAME } from '../lib/opening-mode.js'

const declaration = JSON.parse(readFileSync(new URL('../atlas/settings.json', import.meta.url), 'utf8'))
const [layout] = declaration.items

test('the shipped layout publishes exactly the two modes from Config and a mode-free stop', () => {
  assert.equal(declaration.owner, PACKAGE_NAME)
  assert.deepEqual(declaration.preferences, [{ id: 'mode', scope: 'profile', values: ['left-sidebar', 'fullscreen'] }])
  assert.deepEqual(new Set(declaration.preferences[0].values), new Set(OPENING_MODES))
  assert.deepEqual(layout.options.map(o => o.target), [{ enabled: false },
    ...declaration.preferences[0].values.map(mode => ({ enabled: true, mode }))])
})

test('the preference distinguishes a saved default, rejects invalid writes and retires with settings', async () => {
  const row = { ns: ENTRY_ID, user: {}, value: { mode: 'left-sidebar' }, revision: 7 }
  const writes = []
  let mode, dispose
  apply({ inject(_, register) {
    dispose = register({
      effect() {},
      settings: { describe: () => [row], update: (...args) => writes.push(args) },
      provide(key, api) {
        assert.equal(key, `atlas:${PACKAGE_NAME}#${layout.id}`)
        assert.equal(api.version, declaration.version)
        mode = api.mode
      },
    })
  } })
  assert.deepEqual(mode.read(), { state: 'inherited', value: 'left-sidebar' })
  row.user = row.value
  assert.deepEqual(mode.read(), { state: 'explicit', value: 'left-sidebar' })
  await mode.write('fullscreen')
  await assert.rejects(mode.write('push'), /Invalid opening mode/)
  row.user = { mode: 'bad' }
  assert.equal(mode.read().state, 'unavailable')
  await assert.rejects(mode.write('fullscreen'), /unavailable/)
  row.user = {}
  dispose()
  assert.equal(mode.read().state, 'unavailable')
  await assert.rejects(mode.write('fullscreen'), /unavailable/)
  assert.deepEqual(writes, [[ENTRY_ID, { mode: 'fullscreen' }, 7]])
})
