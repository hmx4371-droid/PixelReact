const { app, BrowserWindow, Menu, protocol, session, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')

const DIST = path.join(__dirname, '..', 'dist')
const ORIGIN = 'app://bundle'
const DEV_URL = 'http://127.0.0.1:5183/'
const IS_SMOKE = process.argv.includes('--smoke')
const IS_DEV = process.argv.includes('--dev')

const SMOKE_DIR = path.join(process.cwd(), '.cache', 'smoke')
const userDataArg = process.argv.find((a) => a.startsWith('--userdata='))

if (userDataArg) app.setPath('userData', path.resolve(userDataArg.slice('--userdata='.length)))
else if (IS_SMOKE) app.setPath('userData', path.join(SMOKE_DIR, 'userdata'))
else if (IS_DEV) app.setPath('userData', path.join(app.getPath('appData'), '像素修补台-dev'))

// 必须在 ready 之前注册：standard 让 ./assets/x 解析成 app://bundle/assets/x，
// secure 让页面进入安全上下文（剪贴板写入要求），否则 IndexedDB / clipboard 都会降级。
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

async function serveFromDist(request) {
  let pathname = '/'
  try {
    pathname = decodeURIComponent(new URL(request.url).pathname)
  } catch {
    return new Response('bad request', { status: 400 })
  }
  if (pathname.includes('..') || pathname.includes('\0')) return new Response('forbidden', { status: 403 })

  const rel = pathname.replace(/^[\\/]+/, '') || 'index.html'
  const abs = path.resolve(DIST, rel)
  if (abs !== DIST && !abs.startsWith(DIST + path.sep)) return new Response('forbidden', { status: 403 })

  try {
    const body = await fs.promises.readFile(abs)
    const ext = path.extname(abs).toLowerCase()
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: {
        'content-type': MIME[ext] || 'application/octet-stream',
        'cache-control': ext === '.html' ? 'no-store' : 'public, max-age=31536000, immutable',
      },
    })
  } catch {
    // 单页应用没有路由，只对页面请求回 index.html；静态资源 404 就是 404
    if ((request.headers.get('accept') || '').includes('text/html')) {
      try {
        const html = await fs.promises.readFile(path.join(DIST, 'index.html'))
        return new Response(new Uint8Array(html), {
          status: 200,
          headers: { 'content-type': MIME['.html'], 'cache-control': 'no-store' },
        })
      } catch {
        /* fallthrough */
      }
    }
    return new Response('not found', { status: 404 })
  }
}

function stateFile() {
  return path.join(app.getPath('userData'), 'window-state.json')
}

function readState() {
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
    const bounds = { x: raw.x, y: raw.y, width: raw.width, height: raw.height }
    if (Number.isFinite(bounds.x) && Number.isFinite(bounds.y) && bounds.width > 400 && bounds.height > 300) {
      const visible = screen.getAllDisplays().some((d) => {
        const a = d.workArea
        return bounds.x < a.x + a.width - 80 && bounds.x + bounds.width > a.x + 80 && bounds.y < a.y + a.height - 40 && bounds.y + bounds.height > a.y
      })
      if (visible) return { ...bounds, maximized: !!raw.maximized }
    }
  } catch {
    /* 首次启动没有状态文件 */
  }
  return { width: 1440, height: 900, maximized: false }
}

function writeState(win) {
  try {
    const b = win.getNormalBounds()
    fs.writeFileSync(stateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() }))
  } catch (err) {
    console.warn('[window-state]', err.message)
  }
}

function filterOf(name) {
  const ext = path.extname(name).toLowerCase()
  if (ext === '.png') return [{ name: 'PNG 图片', extensions: ['png'] }]
  if (ext === '.webp') return [{ name: 'WebP 图片', extensions: ['webp'] }]
  if (ext === '.jpg' || ext === '.jpeg') return [{ name: 'JPEG 图片', extensions: ['jpg', 'jpeg'] }]
  if (ext === '.svg') return [{ name: 'SVG 矢量图', extensions: ['svg'] }]
  if (ext === '.json') return [{ name: '工程文件', extensions: ['json'] }]
  if (ext === '.hex') return [{ name: '调色板', extensions: ['hex'] }]
  if (ext === '.gpl') return [{ name: 'GIMP 调色板', extensions: ['gpl'] }]
  return []
}

function decodeName(name) {
  try {
    return name.includes('%') ? decodeURIComponent(name) : name
  } catch {
    return name
  }
}

function wireSession() {
  const ses = session.defaultSession

  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'clipboard-sanitized-write'))
  ses.setPermissionCheckHandler((_wc, permission) => permission === 'clipboard-sanitized-write')

  ses.on('will-download', (_event, item) => {
    const name = decodeName(item.getFilename()) || 'download'
    if (typeof item.setSaveDialogOptions === 'function') {
      item.setSaveDialogOptions({
        title: '保存文件',
        defaultPath: path.join(app.getPath('downloads'), name),
        filters: filterOf(name),
      })
    }
    item.once('done', (_e, state) => {
      if (state !== 'completed') console.warn('[download]', state, name)
    })
  })
}

function createWindow() {
  const st = readState()
  const win = new BrowserWindow({
    x: st.x,
    y: st.y,
    width: st.width,
    height: st.height,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#efece5',
    title: '像素修补台',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
    },
  })

  win.once('ready-to-show', () => {
    if (st.maximized) win.maximize()
    // smoke 也要真正显示，隐藏窗口截不到画面
    if (IS_SMOKE) win.showInactive()
    else win.show()
  })
  win.on('close', () => writeState(win))

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  win.webContents.on('will-navigate', (e, url) => {
    // 也挡住「把图片拖到窗口空白处」导致的 file:// 导航
    if (!url.startsWith(ORIGIN + '/') && !(IS_DEV && url.startsWith(DEV_URL))) e.preventDefault()
  })

  // 无菜单方案下补一个开发者工具快捷键，其余交给网页自身与 Chromium 原生编辑命令
  win.webContents.on('before-input-event', (event, input) => {
    const devtools = input.key === 'F12' || (input.control && input.shift && (input.key || '').toLowerCase() === 'i')
    if (input.type === 'keyDown' && devtools) {
      win.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  if (IS_DEV) win.loadURL(DEV_URL)
  else win.loadURL(`${ORIGIN}/index.html`)

  return win
}

async function runSmoke(win) {
  const wc = win.webContents
  await new Promise((r) => setTimeout(r, 1800))
  let probe
  try {
    probe = await wc.executeJavaScript(`(async () => {
      const idb = await new Promise((res) => {
        try {
          const req = indexedDB.open('smoke-db', 1)
          req.onupgradeneeded = () => req.result.createObjectStore('kv')
          req.onsuccess = () => { req.result.close(); res('ok') }
          req.onerror = () => res('error:' + (req.error && req.error.name))
          req.onblocked = () => res('blocked')
        } catch (e) { res('throw:' + e.name) }
      })
      return {
        origin: location.origin,
        secure: window.isSecureContext,
        idb,
        clip: typeof navigator.clipboard?.write === 'function',
        mounted: !!document.querySelector('#root *'),
        title: document.title,
      }
    })()`)
  } catch (err) {
    probe = { error: String(err && err.message) }
  }

  let png = Buffer.alloc(0)
  try {
    const image = await wc.capturePage()
    png = image.toPNG()
  } catch (err) {
    console.warn('[smoke] capture failed', err.message)
  }
  const shot = path.join(SMOKE_DIR, 'smoke.png')
  try {
    fs.mkdirSync(SMOKE_DIR, { recursive: true })
    fs.writeFileSync(shot, png)
  } catch {
    /* 截图失败不影响断言 */
  }

  const ok =
    probe.origin === ORIGIN &&
    probe.secure === true &&
    probe.idb === 'ok' &&
    probe.clip === true &&
    probe.mounted === true &&
    png.length > 20000

  console.log('SMOKE ' + JSON.stringify({ ok, version: app.getVersion(), png: shot, bytes: png.length, ...probe }))
  app.exit(ok ? 0 : 1)
}

const gotLock = IS_SMOKE ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.setAppUserModelId('com.pixelmend.desktop')
  Menu.setApplicationMenu(null)

  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })

  app.whenReady().then(async () => {
    protocol.handle('app', serveFromDist)
    wireSession()
    const win = createWindow()
    if (IS_SMOKE) runSmoke(win)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => app.quit())
}
