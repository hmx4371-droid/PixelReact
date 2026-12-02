# 像素修补台

给 AI 生成的像素画做局部微调：把一张 PNG 还原成可编辑的格子，改几笔，再按需要的尺寸和格式导出。

纯前端（Web 版）或独立桌面程序（Windows），图片只在本机处理，不会上传。

![界面截图](docs/screenshot.png)

## 下载（Windows x64）

到 [Releases](https://github.com/hmx4371-droid/PixelReact/releases/latest) 页下载，两个包内容一样：

| 文件 | 说明 |
| --- | --- |
| `PixelMend-Setup-0.1.0.exe` | 安装版，装完桌面和开始菜单会生成「像素修补台」快捷方式，双击即开（无地址栏的独立窗口） |
| `PixelMend-Portable-0.1.0.exe` | 免安装单文件，双击即用，可放 U 盘 |

> 没有做代码签名，Windows 首次运行可能提示「已保护你的电脑」，点「更多信息 → 仍要运行」即可。
>
> 自动保存的草稿在 `%APPDATA%\像素修补台`，安装版与便携版共用，卸载不会清掉。

## 网页版 / 从源码跑

```bash
npm install
npm run dev        # http://localhost:5183
```

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 浏览器里开发，热更新 |
| `npm run build` | 类型检查 + 打包到 `dist/` |
| `npm test` | 网格检测与量化单测 |
| `npm run app` | 用 Electron 直接开桌面窗口（读 `dist/`，需先 build） |
| `npm run icon` | 重新生成 `build/icon.ico` 与 `electron/icon.png` |
| `npm run smoke` | 构建后跑桌面端自检（origin、IndexedDB、剪贴板、首帧截图） |
| `npm run dist:win` | 出 Windows 安装包与便携版到 `dist-pkg/` |

桌面版用自定义协议 `app://bundle` 加载页面，而不是 `file://`。原因很实际：`file://` 是不透明 origin，IndexedDB 会直接被拒，自动保存整个失效。

## 导入：把图变回格子

拖入 PNG / JPG / WebP（或 `Ctrl+O`）。对话框会自动做四件事，并在左右两块预览里给你核对：

1. **网格**：列 × 行、格宽、偏移。左侧原图叠了网格线，拖动画面可以整体挪动偏移；每 8 格有主线，方便数格。
2. **调色板**：AI 图常把同一块颜色打散成几十个近似色，这里按 CIELAB 色差合并。颜色上限默认按图自动选（在 8/12/16/24/32/48 里挑第一个平均色差 ≤ 3.1 的档），也可以手动改。
3. **背景**：取边框投票出的颜色 + 连通区域判定，转成透明。只清和边缘相连的那片，角色内部的白色会保留。也可以选「保留」。
4. **裁剪**：勾「裁到内容边界」去掉四周的空透明格。右侧红框就是最终输出的边界。

合并阈值：噪声多的图用 2–3；本身带渐变的图别超过 1.5，否则渐变会被压成几块。

![导入面板](docs/import.png)

实测两张 768×768 的 AI 出图都是 48 × 48 格、格宽 16px、偏移 0，自动选出 16 色与 32 色，单格平均色差 2.5 / 3.0，最大 8.4 / 11.5。

## 编辑

| 操作 | 快捷键 |
| --- | --- |
| 铅笔 / 橡皮 / 油漆桶 | `B` / `E` / `G` |
| 直线 / 矩形 / 选区 / 取色器 | `L` / `R` / `M` / `I` |
| 笔头大小 | `[` `]` |
| 撤销 / 重做 | `Ctrl+Z` / `Ctrl+Shift+Z` |
| 全选 / 复制 / 剪切 / 粘贴 | `Ctrl+A` `C` `X` `V` |
| 缩放适配 / 实际大小 | `1` / `2` |
| 平移画布 | 空格拖动，或中键拖动 |
| 临时看原图 | 按住 `\` |
| 快捷键说明 | `?` |

右侧面板管调色板、画布尺寸、左右/上下对称、参考层（原图，可调透明度与叠加显示）。

## 导出

- **PNG**：1–32 倍放大，背景透明或纯色，可选叠网格线，最近邻采样不糊边；也能直接复制到剪贴板。
- **WebP / JPEG**：带质量滑杆。
- **SVG**：横向 run 合并成 `<rect>`，带 `shape-rendering="crispEdges"`，放大不失真，适合排版和再加工。
- **调色板**：`.hex` / `.gpl`。
- **工程文件** `.pxproj.json`：RLE 压缩的像素数据 + 调色板 + 原图参考，下次打开接着改。

桌面版导出会弹系统「另存为」对话框，可选目录、可改名。

## 自动保存

编辑内容自动存进 IndexedDB，刷新或重开窗口会恢复上次草稿。要跨设备或长期留存，用「保存工程」导出 `.pxproj.json`。

## 实现要点

- **网格检测**：对行列分别做梯度投影，穷举格距做相位扫描，打分 `ratio × purity`——`ratio` 挡掉噪声导致的细分格，`purity` 挡掉倍频误判，最后 ±0.55px 亚像素精修。干净图置信度 1.0，1:1 图直接走 identity 分支。
- **采样**：中心 / 中值 / 众数 / 均值四种，格内取半径 0.6 的圆。
- **调色板**：CIELAB (D65) + ΔE76，最近邻成对合并（优先队列加版本号懒删除），比 k-means 更不容易吞掉小面积的醒目色。
- **渲染**：`Uint32Array`（0xAABBGGRR，与小端 ImageData 内存布局一致）存像素，一次 `putImageData` 上屏；网格、光标、选区走独立覆盖层。
- **撤销**：差量 patch（idx / before / after），64MB 字节预算按栈底淘汰。
- **桌面壳**：Electron 主进程用 `protocol.handle('app', ...)` 从 `dist/` 读文件（asar 内可读），`standard + secure` 才能让相对路径解析和剪贴板写入都正常；不注册应用菜单，避免菜单加速键抢走画布的 `Ctrl+Z`。
- **界面**：手写组件与图标，不用 UI 库、不引在线字体、没有渐变和投影，激活色只有一个焦橙。

## 脚本与测试

```bash
npm test                                      # 合成噪声图的检测断言
PIXEL_TEST_IMAGES="a.png;b.png" npm test      # 额外跑真实图片
node scripts/quality.mjs a.png b.png          # 导入保真度：平均/最大色差、透明占比
node scripts/shots.mjs a.png b.png            # 关键界面截图到 .shots/
node scripts/export-test.mjs b.png            # PNG/SVG/工程导出与草稿恢复
node scripts/tools-test.mjs a.png             # 绘制、选区移动、油漆桶、撤销
node scripts/electron-test.mjs a.png          # 在真实 Electron 窗口里回归
```

截图脚本用 `playwright-core` 驱动本机浏览器，可用 `EDGE_PATH` 指定可执行文件；图片路径走参数或 `PIXEL_TEST_IMAGES`，仓库里不带测试图。

## 边界

- 只做单图层。假定输入是整数倍放大的像素图，不处理手绘倾斜、逐格不对齐的矫正。
- 量化在主线程跑。48 × 48 无感，2000px 以上的图会有几百毫秒卡顿。
- SVG 按颜色分组出矩形，没做调色板索引压缩，色数很多时体积会偏大。
- 桌面版目前只有 Windows x64。
