// 在真实 Electron 窗口里跑一遍关键交互：导入 → 画 → 撤销 → 导出面板
import { _electron as electron } from 'playwright-core'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { testImage } from './_env.mjs'

const require = createRequire(import.meta.url)
const electronPath = require('electron')
const IMG = testImage(0)
const OUT = '.cache/e2e'
mkdirSync(OUT, { recursive: true })

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.NODE_OPTIONS

const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--userdata=.cache/e2e-userdata'],
  env,
})
const page = await app.firstWindow()
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
await page.waitForSelector('.stage-frame', { timeout: 20000 })

const origin = await page.evaluate(() => location.origin)
const footer = () => page.locator('.side-panel').innerText()

// 1. 导入
await page.locator('input[type=file][accept^="image/png"]').setInputFiles(IMG)
await page.waitForTimeout(1600)
const imp = await page.locator('.import-controls').innerText()
await page.screenshot({ path: `${OUT}/1-import.png` })
await page.getByRole('button', { name: '导入到画布' }).click()
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}/2-editor.png` })
const afterImport = await footer()

// 2. 画一笔 + 撤销
const box = await page.locator('.stage-frame').boundingBox()
await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5)
await page.waitForTimeout(300)
const afterPaint = await footer()
await page.keyboard.press('Control+z')
await page.waitForTimeout(300)
const afterUndo = await footer()

// 3. 导出面板
await page.getByRole('button', { name: '导出', exact: true }).click()
await page.waitForTimeout(600)
const modal = await page.locator('.modal, [role=dialog]').first().isVisible().catch(() => false)
await page.screenshot({ path: `${OUT}/3-export.png` })
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

const pick = (s) => (s.match(/撤销记录 (\d+) 步/) ?? [])[1]
const result = {
  origin,
  importGrid: (imp.match(/网格\s*(\d+ × \d+)/) ?? [])[1],
  importColors: (imp.match(/调色板\s*(\d+ 色)/) ?? [])[1],
  canvas: (afterImport.match(/画布 (\d+ × \d+)/) ?? [])[1],
  undoSteps: [pick(afterImport), pick(afterPaint), pick(afterUndo)],
  exportModal: modal,
}
console.log(JSON.stringify(result))
const ok = result.origin === 'app://bundle' && result.undoSteps[1] === '1' && result.undoSteps[2] === '0' && result.exportModal
await app.close()
process.exit(ok ? 0 : 1)
