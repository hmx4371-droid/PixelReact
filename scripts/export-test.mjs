import { chromium } from 'playwright-core'
import { mkdirSync, copyFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { readFileSync } from 'node:fs'
import { testImage } from './_env.mjs'

const OUT = process.env.SHOT_DIR || '.shots'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

await page.goto('http://localhost:5183/', { waitUntil: 'networkidle' })
await page.locator('input[type=file][accept^="image/png"]').setInputFiles(testImage(1))
await page.waitForTimeout(1200)
await page.getByRole('button', { name: '导入到画布' }).click()
await page.waitForTimeout(800)

// 导出 PNG
await page.getByRole('button', { name: '导出', exact: true }).click()
await page.waitForTimeout(600)
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: /导出 PNG/ }).click(),
])
const p = await download.path()
copyFileSync(p, `${OUT}/out-16x.png`)
const png = PNG.sync.read(readFileSync(`${OUT}/out-16x.png`))
console.log('png', png.width, png.height, 'alpha@0,0', png.data[3], 'suggested', download.suggestedFilename())

// 再导出 SVG
await page.getByRole('button', { name: '导出', exact: true }).click()
await page.waitForTimeout(500)
await page.getByText('SVG', { exact: true }).click()
await page.waitForTimeout(300)
const [svgDl] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: /导出 SVG/ }).click(),
])
const svgPath = await svgDl.path()
const svgText = readFileSync(svgPath, 'utf8')
console.log('svg bytes', svgText.length, 'rects', (svgText.match(/<rect/g) || []).length, 'hasCrisp', svgText.includes('crispEdges'))

// 保存工程
await page.getByRole('button', { name: '导出', exact: true }).click()
await page.waitForTimeout(400)
const [projDl] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: '保存工程' }).click(),
])
const projPath = await projDl.path()
copyFileSync(projPath, `${OUT}/project.pxproj.json`)
const proj = JSON.parse(readFileSync(projPath, 'utf8'))
console.log('project', proj.width, proj.height, 'runs', proj.runs.length, 'palette', proj.palette.length, 'ref?', !!proj.reference)
await page.keyboard.press('Escape')

// 刷新，看草稿是否恢复
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const sizeText = await page.locator('.statusbar').innerText()
console.log('status after reload:', sizeText.replace(/\n/g, ' | '))
await page.screenshot({ path: `${OUT}/11-restored.png` })

// 打开工程文件
await page.locator('input[accept=".json,application/json"]').setInputFiles(`${OUT}/project.pxproj.json`)
await page.waitForTimeout(800)
await page.screenshot({ path: `${OUT}/12-opened.png` })

// 大画布性能：新建 128，涂抹
await page.getByRole('button', { name: '新建' }).click()
await page.waitForTimeout(200)
await page.locator('.modal input[type=number]').first().fill('128')
await page.locator('.modal input[type=number]').nth(1).fill('128')
await page.getByRole('button', { name: '创建' }).click()
await page.waitForTimeout(600)
const t0 = Date.now()
const box = await page.locator('.stage-frame').boundingBox()
for (let i = 0; i < 5; i++) {
  await page.mouse.move(box.x + 40, box.y + 40 + i * 8)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 40, box.y + 60 + i * 8, { steps: 30 })
  await page.mouse.up()
}
console.log('5 strokes ms', Date.now() - t0)
await page.screenshot({ path: `${OUT}/13-128.png` })

console.log('errors', errors)
await browser.close()
