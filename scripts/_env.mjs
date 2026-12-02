// 脚本共用的环境变量：都可用环境变量覆盖，不写死本机路径
export const EDGE =
  process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

export const OUT = process.env.SHOT_DIR || '.shots'

const FROM_ENV = (process.env.PIXEL_TEST_IMAGES || '')
  .split(/[;,]/)
  .map((s) => s.trim())
  .filter(Boolean)

/** 取第 i 张测试图：命令行里带的路径 > 环境变量 > 报错退出 */
export function testImage(i = 0) {
  const fromArgv = process.argv.slice(2).filter((a) => /\.(png|jpe?g|webp)$/i.test(a))
  const file = fromArgv[i] ?? FROM_ENV[i]
  if (!file) {
    console.error(
      '缺少测试图。用法：node scripts/xxx.mjs <图片路径>\n' +
        '或设置 PIXEL_TEST_IMAGES="a.png;b.png"',
    )
    process.exit(1)
  }
  return file
}

export function allTestImages() {
  const fromArgv = process.argv.slice(2).filter((a) => /\.(png|jpe?g|webp)$/i.test(a))
  const files = fromArgv.length ? fromArgv : FROM_ENV
  if (!files.length) {
    console.error('缺少测试图。用法：node scripts/quality.mjs a.png b.png')
    process.exit(1)
  }
  return files
}
