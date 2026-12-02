// 调用 electron-builder：补镜像、清掉污染环境的变量，跨 shell 都能跑
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const candidates = [
  'node_modules/electron-builder/cli.js',
  'node_modules/electron-builder/out/cli/cli.js',
  'node_modules/electron-builder/lib/cli/cli.js',
]

const cli = candidates.map((c) => path.join(root, c)).find((p) => existsSync(p))
if (!cli) {
  console.error('没找到 electron-builder，先跑 npm install')
  process.exit(1)
}

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.NODE_OPTIONS
env.ELECTRON_MIRROR ||= 'https://npmmirror.com/mirrors/electron/'
env.ELECTRON_BUILDER_BINARIES_MIRROR ||= 'https://npmmirror.com/mirrors/electron-builder-binaries/'
// 缓存留在工作区内，避免被沙箱拦在 %LOCALAPPDATA%
env.ELECTRON_BUILDER_CACHE ||= path.join(root, '.cache', 'electron-builder')
env.ELECTRON_CACHE ||= path.join(root, '.cache', 'electron')

const res = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { stdio: 'inherit', env })
process.exit(res.status ?? 1)
