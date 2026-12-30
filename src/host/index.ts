import type { Context } from '@deepseek-ai/cordis'
import type { SettingsDescriptor } from '@deepseek-ai/dsh-settings'
// Bundled from @deepseek-ai/schemastery 3.19.0, src/index.ts (object, union, const).
import z from '@deepseek-ai/schemastery'
import { DEFAULT_MODE, ENTRY_ID, isOpeningMode, OPENING_MODES, PACKAGE_NAME } from '../lib/opening-mode.js'

export const Config = z.object({
  mode: z.union(OPENING_MODES.map(mode => z.const(mode))).default(DEFAULT_MODE).volatile(),
})

function savedMode({ user, value }: SettingsDescriptor) {
  if (!value || typeof value !== 'object' || !('mode' in value) || !isOpeningMode(value.mode)) return
  if (user === undefined || (user && typeof user === 'object' && !Array.isArray(user) && !Object.keys(user).length)) {
    return { state: 'inherited', value: value.mode } as const
  }
  if (user && typeof user === 'object' && 'mode' in user && user.mode === value.mode) {
    return { state: 'explicit', value: value.mode } as const
  }
}

export function apply(ctx: Pick<Context, 'fiber' | 'inject'>): void {
  ctx.inject(['settings'], (scope: Pick<Context, 'settings' | 'effect' | 'provide'>) => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
    let active = true
    function snapshot() {
      if (!active) return
      const row = scope.settings.describe({ redactSecrets: true }).find(row => row.ns === ENTRY_ID)
      const saved = row && savedMode(row)
      if (saved) return { saved, revision: row.revision }
    }
    scope.provide(`atlas:${PACKAGE_NAME}#wide-layout`, {
      version: 1,
      mode: {
        read() {
          return snapshot()?.saved ?? { state: 'unavailable', reason: 'mode' }
        },
        async write(value: unknown) {
          if (!isOpeningMode(value)) throw new TypeError('Invalid opening mode')
          const row = snapshot()
          if (!row) throw new Error('Opening mode unavailable')
          await scope.settings.update(ENTRY_ID, { mode: value }, row.revision)
        },
      },
    })
    return () => { active = false }
  })
}
