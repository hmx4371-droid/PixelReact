import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './Icon'

type Variant = 'ghost' | 'outline' | 'primary' | 'danger'
type Size = 'sm' | 'md'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: IconName
  active?: boolean
}

export function Button({ variant = 'ghost', size = 'md', icon, active, children, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn ${className ?? ''}`}
      data-variant={variant}
      data-size={size}
      data-icon={!children || undefined}
      data-active={active || undefined}
      {...rest}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  )
}

export function IconButton({
  icon,
  label,
  ...rest
}: Omit<ButtonProps, 'children'> & { icon: IconName; label: string }) {
  return (
    <Button {...rest} icon={icon} aria-label={label} title={label} variant={rest.variant ?? 'ghost'} />
  )
}

export function NumField({
  value,
  onChange,
  min = 1,
  max = 2048,
  step = 1,
  width,
  suffix,
  disabled,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  width?: number
  suffix?: string
  disabled?: boolean
}) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, width: width ?? '100%' }}>
      <input
        className="num-input"
        type="number"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          const next = Number(e.target.value)
          if (!Number.isFinite(next)) return
          onChange(Math.min(max, Math.max(min, next)))
        }}
      />
      {suffix ? <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>{suffix}</span> : null}
    </span>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T
  options: { value: T; label: string; title?: string }[]
  onChange: (v: T) => void
  disabled?: boolean
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          data-active={o.value === value || undefined}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  title,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  title?: string
}) {
  return (
    <button type="button" className="toggle-row" onClick={() => onChange(!checked)} title={title}>
      <span>{label}</span>
      <span className="check" data-on={checked || undefined}>
        {checked ? <Icon name="check" size={11} /> : null}
      </span>
    </button>
  )
}

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}: {
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  disabled?: boolean
}) {
  return (
    <input
      className="range"
      type="range"
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}

export function Modal({
  title,
  subtitle,
  onClose,
  width = 960,
  children,
  footer,
}: {
  title: string
  subtitle?: ReactNode
  onClose: () => void
  width?: number | string
  children: ReactNode
  footer?: ReactNode
}) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="modal"
        style={{ width }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        ref={ref}
      >
        <div className="modal-head">
          <h2 id={id}>{title}</h2>
          {subtitle ? <span className="sub">{subtitle}</span> : null}
          <button className="modal-close" type="button" onClick={onClose} aria-label="关闭">
            <Icon name="close" />
          </button>
        </div>
        {children}
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

export function StatLine({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="stat-line">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}
