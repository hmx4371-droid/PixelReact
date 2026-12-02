// 启动 Electron 的包装器：清掉会把 electron.exe 变成普通 Node 的环境变量
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

let electronPath
try {
  electronPath = require('electron')
} catch {
  console.error('没找到 electron，先跑 npm install')
  process.exit(1)
}

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.NODE_OPTIONS

const child = spawn(electronPath, ['.', ...process.argv.slice(2)], { stdio: 'inherit', env })
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)))
child.on('error', (err) => {
  console.error('启动失败：', err.message)
  process.exit(1)
})
