import { chromium } from 'playwright-core'
import { testImage } from './_env.mjs'

const OUT = process.env.SHOT_DIR || '.shots'
const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto('http://localhost:5183/', { waitUntil: 'networkidle' })
await page.evaluate(() => indexedDB.deleteDatabase('keyval-store'))
await page.reload({ waitUntil: 'networkidle' })

await page.locator('input[type=file][accept^="image/png"]').setInputFiles(testImage(0))
await page.waitForTimeout(1200)
await page.getByRole('button', { name: '导入到画布' }).click()
await page.waitForTimeout(800)

const box = await page.locator('.stage-frame').boundingBox()
const cell = box.width / 48
const at = (cx, cy) => ({ x: box.x + (cx + 0.5) * cell, y: box.y + (cy + 0.5) * cell })

// 选区：框住头部
await page.keyboard.press('m')
let p1 = at(14, 8)
let p2 = at(33, 24)
await page.mouse.move(p1.x, p1.y)
await page.mouse.down()
await page.mouse.move(p2.x, p2.y, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(200)
await page.screenshot({ path: `${OUT}/20-select.png` })

// 移动选区内容
p1 = at(24, 16)
p2 = at(28, 18)
await page.mouse.move(p1.x, p1.y)
await page.mouse.down()
await page.mouse.move(p2.x, p2.y, { steps: 8 })
await page.mouse.up()
await page.waitForTimeout(250)
await page.screenshot({ path: `${OUT}/21-moved.png` })

// 撤销移动
await page.keyboard.press('Control+z')
await page.waitForTimeout(200)

// 油漆桶
await page.keyboard.press('g')
await page.locator('.hex-input').first().fill('#2a7fff')
await page.locator('.hex-input').first().press('Enter')
const c = at(24, 30)
await page.mouse.click(c.x, c.y)
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/22-bucket.png` })

console.log('errors', errors)
await browser.close()
