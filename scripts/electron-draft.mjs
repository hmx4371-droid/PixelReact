import { _electron as electron } from 'playwright-core'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.NODE_OPTIONS
const app = await electron.launch({ executablePath: require('electron'), args: ['.', '--userdata=.cache/e2e-userdata'], env })
const page = await app.firstWindow()
await page.waitForSelector('.side-panel', { timeout: 20000 })
await page.waitForTimeout(1800)
const footer = await page.locator('.side-panel').innerText()
const status = await page.locator('.statusbar').innerText()
console.log(JSON.stringify({ canvas: (footer.match(/画布 (\d+ × \d+)/) ?? [])[1], saved: /已保存/.test(status), status: status.replace(/\n/g, ' | ') }))
await page.screenshot({ path: '.cache/e2e/4-restored.png' })
await app.close()
