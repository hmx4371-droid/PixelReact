import { Modal } from './controls'

const ROWS: [string, string][] = [
  ['B', '铅笔'],
  ['E', '橡皮'],
  ['G', '油漆桶'],
  ['L', '直线'],
  ['R', '矩形'],
  ['C', '圆形'],
  ['M', '选区'],
  ['I / Alt', '取色器'],
  ['[ ]', '笔头大小'],
  ['空格 + 拖动', '平移画布'],
  ['滚轮', '缩放画布'],
  ['1 / 2', '适应窗口 / 100%'],
  ['按住 \\', '对比原图'],
  ['Ctrl + Z', '撤销'],
  ['Ctrl + Shift + Z', '重做'],
  ['Ctrl + A', '全选'],
  ['Ctrl + C / X / V', '复制 / 剪切 / 粘贴'],
  ['Delete', '清空选区'],
  ['Esc', '取消选区'],
  ['Ctrl + S', '保存工程文件'],
  ['Ctrl + O', '打开工程'],
]

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="快捷键"
      subtitle="画布上按住空格可以随时拖动"
      onClose={onClose}
      width={520}
      footer={
        <>
          <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>
            所有处理都在本地完成，关掉页面之前会自动保存草稿。
          </span>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 10, color: 'var(--ink-3)', fontFamily: 'var(--mono)', opacity: 0.7 }}>
            TrulyYes 制作
          </span>
        </>
      }
    >
      <div className="shortcut-list">
        {ROWS.map(([key, action]) => (
          <div className="shortcut-row" key={key}>
            <span>{action}</span>
            <span className="kbd">{key}</span>
          </div>
        ))}
      </div>
    </Modal>
  )
}
