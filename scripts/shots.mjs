import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { testImage } from './_env.mjs'

const OUT = process.env.SHOT_DIR || '.shots'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

await page.goto('http://localhost:5183/', { waitUntil: 'networkidle' })
await page.evaluate(() => indexedDB.deleteDatabase('keyval-store'))
await page.reload({ waitUntil: 'networkidle' })
await page.screenshot({ path: `${OUT}/01-empty.png` })

// 新建画布
await page.getByRole('button', { name: '新建画布' }).click()
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/02-new.png` })
await page.keyboard.press('Escape')

// 导入第一张
await page.locator('input[type=file][accept^="image/png"]').setInputFiles(testImage(0))
await page.waitForTimeout(1200)
await page.screenshot({ path: `${OUT}/03-import.png` })
await page.getByRole('button', { name: '导入到画布' }).click()
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}/04-editor.png` })

// 关闭参考层，选红色画一笔
await page.getByText('叠加显示原图').click()
await page.locator('.hex-input').first().fill('#ff2d2d')
await page.locator('.hex-input').first().press('Enter')
const box = await page.locator('.stage-frame').boundingBox()
const cx = box.x + box.width / 2
const cy = box.y + box.height / 2
await page.mouse.move(cx - 40, cy - 90)
await page.mouse.down()
await page.mouse.move(cx + 40, cy - 30, { steps: 12 })
await page.mouse.up()
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/05-painted.png` })

// 导出面板 + SVG
await page.getByRole('button', { name: '导出', exact: true }).click()
await page.waitForTimeout(700)
await page.screenshot({ path: `${OUT}/06-export.png` })
await page.getByText('SVG', { exact: true }).click()
await page.waitForTimeout(600)
await page.screenshot({ path: `${OUT}/07-export-svg.png` })
await page.keyboard.press('Escape')

// 撤销
await page.keyboard.press('Control+z')
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/08-undo.png` })

// 第二张图
await page.locator('input[type=file][accept^="image/png"]').setInputFiles(testImage(1))
await page.waitForTimeout(1300)
await page.screenshot({ path: `${OUT}/09-import2.png` })
await page.getByRole('button', { name: '导入到画布' }).click()
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}/10-editor2.png` })

console.log('errors:', errors)
await browser.close()
