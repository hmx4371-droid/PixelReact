import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { allTestImages } from './_env.mjs'

const FILES = allTestImages()
const browser = await chromium.launch({ executablePath: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
await page.goto('http://localhost:5183/', { waitUntil: 'networkidle' })

for (const file of FILES) {
  const b64 = readFileSync(file).toString('base64')
  const out = await page.evaluate(async (dataUrl) => {
    const { autoDetect, buildImport, suggestMaxColors } = await import('/src/import/pipeline.ts')
    const { deltaE, toHex } = await import('/src/core/color.ts')
    const { sampleCells } = await import('/src/import/sample.ts')
    const img = new Image()
    img.src = dataUrl
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const imageData = ctx.getImageData(0, 0, img.width, img.height)
    const { grid, settings } = autoDetect(imageData)
    const limit = suggestMaxColors(imageData, grid, settings.sample, settings.radius)
    const bitmap = await createImageBitmap(img)
    const res = buildImport(imageData, bitmap, { ...settings, maxColors: limit, crop: true }, 'x.png')
    const cells = sampleCells(imageData, res.grid, settings.sample, settings.radius)
    const crop = res.stats.cropped
    let n = 0, sum = 0, worst = 0, hit = 0, area = 0
    for (let y = 0; y < res.grid.rows; y++) for (let x = 0; x < res.grid.cols; x++) {
      const inCrop = x >= crop.x && x < crop.x + crop.w && y >= crop.y && y < crop.y + crop.h
      if (!inCrop) continue
      area++
      const p = res.doc.data[(y - crop.y) * res.doc.width + (x - crop.x)]
      if ((p >>> 24) === 0) { hit++; continue }
      const d = deltaE(cells[y * res.grid.cols + x], { r: p & 255, g: (p >> 8) & 255, b: (p >> 16) & 255 })
      n++; sum += d
      if (d > worst) worst = d
    }
    return {
      suggest: limit, colors: res.stats.colors, crop: `${crop.w}x${crop.h}`,
      mean: Number((sum / n).toFixed(2)), worst: Number(worst.toFixed(1)),
      transparentPct: Number(((hit / area) * 100).toFixed(1)), bg: toHex(res.background),
    }
  }, `data:image/png;base64,${b64}`)
  console.log(file.split('/').pop(), JSON.stringify(out))
}
await browser.close()
