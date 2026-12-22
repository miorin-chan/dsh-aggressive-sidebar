import { mkdir, readFile, realpath, rm, rmdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { bySel, byText, clickDisplayed, completeSession, moveAway, pressLetterShortcut, workspaceName, type Pilot, type ShotLocale } from '@miorin/dsh-plugin-shots'

interface StoredWorkspace {
  path: string
  title: string
  sessionIds: string[]
  createdAt: string
  updatedAt: string
}

interface PreparedStorage {
  unit: { name: string; version: number }
  global: { defaultWorkspaceId: string; workspaceIds: string[] }
  tables: { workspaces: Record<string, StoredWorkspace> }
}

const filename = 'release-notes.md'
const documentTitles = { zh: '发布核对清单', en: 'Release checklist' }
const checks = { zh: [
  ['界面', '先检查最常用的布局，再确认窄屏没有遮住操作入口。', '核对浅色与深色主题中的组件、对比度和留白。', '检查宽度变化时的滚动与焦点样式。'],
  ['功能', '从空白工作区开始，不沿用之前的标签页或设置。', '打开文件，预览后关闭侧栏。', '重开侧栏并确认键盘焦点回到预览。'],
  ['文档', '截图保留阅读界面所需的上下文。', '更新安装说明，核对两种语言的界面名称。', '确认每个操作说明都能从真实界面复现。'],
  ['版本', '等候自动发布完成后，从干净环境复查。', '比对发布包中的文件和已验证构建。', '复查安装、启用和停用。'],
], en: [
  ['Interface', 'Check the most common layout first, then make sure narrow screens hide no controls.', 'Compare components, contrast and spacing in both themes.', 'Check scrolling and focus styles while resizing.'],
  ['Features', 'Start from an empty workspace without earlier tabs or settings.', 'Open a file, preview it, then close the sidebar.', 'Reopen the sidebar and confirm focus returns to the preview.'],
  ['Documentation', 'Keep enough of the interface in each screenshot.', 'Update the installation guide and check the interface names in both languages.', 'Confirm every step can be repeated in the real interface.'],
  ['Version', 'Wait for the automated release, then check again from a clean environment.', 'Compare the packaged files with the verified build.', 'Recheck installing, enabling and disabling.'],
] } as const
const introductions = { zh: '记录界面、功能与文档的发布检查。', en: 'Release checks for the interface, features and documentation.' }
const markdownFor = (locale: ShotLocale) => `# ${documentTitles[locale]}\n\n${introductions[locale]}\n\n${checks[locale].map(([heading, intro, ...items]) =>
  `## ${heading}\n\n${intro}\n\n${items.map(item => `- ${item}`).join('\n\n')}`,
).join('\n\n')}\n`
const panelSelector = '[data-sidebar-right-panel="fullscreen"][data-sidebar-right-open]'
const panel = bySel(panelSelector)
const expand = bySel('button[data-sidebar-right-expand]')
const close = bySel(`${panelSelector} button[data-sidebar-right-toggle]`)
const left = bySel('button[data-sidebar-toggle]')
const doc = bySel(`${panelSelector} [data-document-markdown]`)

export default {
  locales: ['zh', 'en'],
  async seed({ home, workspace }, { locale }) {
    const markdown = markdownFor(locale)
    if (process.platform === 'win32') {
      await writeFile(join(workspace, filename), markdown)
      return
    }
    const cleanDir = `/tmp/workspaces/${workspaceName(locale)}`
    await rm(cleanDir, { recursive: true, force: true })
    await mkdir(cleanDir, { recursive: true })
    try {
      const cleanRoot = await realpath(cleanDir)
      await writeFile(join(cleanRoot, filename), markdown)
      const storagePath = join(home, 'storages', 'workspace.json')
      const storage = JSON.parse(await readFile(storagePath, 'utf8')) as PreparedStorage
      const defaultWorkspace = storage.tables.workspaces[storage.global.defaultWorkspaceId]
      if (storage.unit.name !== 'workspace' || storage.unit.version !== 2 || defaultWorkspace === undefined) {
        throw new Error('Aggressive sidebar requires the prepared workspace fixture (storage v2)')
      }
      defaultWorkspace.path = cleanRoot
      await writeFile(storagePath, `${JSON.stringify(storage, null, 2)}\n`)
    } catch (error) {
      await rm(cleanDir, { recursive: true, force: true })
      await rmdir('/tmp/workspaces').catch(() => {})
      throw error
    }
    return async () => {
      await rm(cleanDir, { recursive: true, force: true })
      await rmdir('/tmp/workspaces').catch(() => {})
    }
  },
  scenes: [{
    id: 'main',
    async capture(page, { locale, pick }) {
      const documentTitle = documentTitles[locale]
      await completeSession(page, undefined, locale)
      await clickDisplayed(page, expand, 'Open right sidebar')
      const entry = byText(pick('工作区文件', 'Workspace files'), `${panelSelector} [data-sidebar-right-guide-entry]`)
      const shortcut = await page.waitFor(`(${entry})?.getAttribute('aria-keyshortcuts')`) as string
      await pressLetterShortcut(page, shortcut, 'P')
      await clickDisplayed(page, bySel(`${panelSelector} [data-files-entry="file"][data-files-path$="${filename}"] button`), 'Release notes')
      await page.waitFor(`(${doc})?.querySelector('h1')?.innerText === ${JSON.stringify(documentTitle)}`)
      await clickDisplayed(page, close, 'Collapse right sidebar')
      await page.waitFor(`!(${panel})`)
      await clickDisplayed(page, expand, 'Reopen right sidebar')
      await moveAway(page)
      const finder = `(${panel})?.closest('[data-rightbar-fullscreen]')`
      const witness = await page.waitFor(`(() => {
        const right = ${panel}
        const doc = ${doc}
        const left = (${left})?.closest('[data-window-drag]')?.parentElement
        const r = right?.getBoundingClientRect()
        const l = left?.getBoundingClientRect()
        const heading = doc?.querySelector('h1')?.innerText
        const focused = document.activeElement
        const bodyFocused = right?.contains(focused) && Boolean(focused.closest('[data-textpreview-body]'))
        if (heading !== ${JSON.stringify(documentTitle)} || !r || !l || !bodyFocused
          || l.left < 0 || l.width < 200 || r.width < 800 || Math.abs(r.left - l.right) > 1 || r.right !== innerWidth) return false
        const content = [...doc.querySelectorAll('h2')].map(el => el.innerText)
        return { document: heading, sections: content, rightMode: right.dataset.sidebarRightPanel,
          leftSidebarVisible: left.checkVisibility(), spansFromLeftSidebar: true, documentHasFocus: bodyFocused }
      })()`)
      return { finder, padding: 0, witness }
    },
  }],
} satisfies Pilot
