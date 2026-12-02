// 生成应用图标：16×16 像素母版 → 整数倍放大，避免任何插值糊边
import pkg from 'pngjs'
import { mkdirSync, writeFileSync } from 'node:fs'

const { PNG } = pkg

// . 浅底 / # 墨色笔杆 / o 焦橙笔头
const ART = [
  '................',
  '............oo..',
  '...........ooo..',
  '..........ooo...',
  '.........ooo....',
  '........####....',
  '.......####.....',
  '......####......',
  '.....####.......',
  '....####........',
  '...####.........',
  '..####..........',
  '.##.............',
  '................',
  '................',
  '................',
]

const COLORS = {
  '.': [0xef, 0xec, 0xe5, 255],
  '#': [0x1b, 0x1a, 0x17, 255],
  o: [0xc2, 0x41, 0x0c, 255],
}

const SIZE = 16
ART.forEach((row, y) => {
  if (row.length !== SIZE) throw new Error(`ART 第 ${y} 行长度是 ${row.length}，应为 ${SIZE}`)
  for (const ch of row) if (!COLORS[ch]) throw new Error(`ART 第 ${y} 行有未知字符 "${ch}"`)
})

function render(cell) {
  const n = SIZE * cell
  const png = new PNG({ width: n, height: n })
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const cx = (x / cell) | 0
      const cy = (y / cell) | 0
      const rgba = COLORS[ART[cy][cx]]
      const corner = (cx === 0 || cx === SIZE - 1) && (cy === 0 || cy === SIZE - 1)
      const i = (y * n + x) << 2
      png.data[i] = rgba[0]
      png.data[i + 1] = rgba[1]
      png.data[i + 2] = rgba[2]
      png.data[i + 3] = corner ? 0 : rgba[3]
    }
  }
  return PNG.sync.write(png)
}

// ICO 允许直接内嵌 PNG（Vista 起）：6 字节目录头 + 每张 16 字节目录项 + 图像数据
function buildIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(images.length, 4)

  let offset = 6 + 16 * images.length
  const entries = images.map(({ size, png }) => {
    const e = Buffer.alloc(16)
    e[0] = size >= 256 ? 0 : size // 0 表示 256
    e[1] = size >= 256 ? 0 : size
    e[2] = 0 // 调色板颜色数
    e[3] = 0 // reserved
    e.writeUInt16LE(1, 4) // color planes
    e.writeUInt16LE(32, 6) // bits per pixel
    e.writeUInt32LE(png.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += png.length
    return e
  })

  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)])
}

mkdirSync('build', { recursive: true })
mkdirSync('electron', { recursive: true })

const sizes = [16, 32, 48, 256].map((size) => ({ size, png: render(size / SIZE) }))
const big = render(16)

writeFileSync('build/icon.png', big)
writeFileSync('build/icon.ico', buildIco(sizes))
writeFileSync('electron/icon.png', big)

console.log('icon ok:', sizes.map((s) => `${s.size}px/${(s.png.length / 1024).toFixed(1)}KB`).join('  '))
