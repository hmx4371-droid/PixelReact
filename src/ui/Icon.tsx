import type { ReactNode, SVGProps } from 'react'

export type IconName =
  | 'pencil'
  | 'eraser'
  | 'bucket'
  | 'line'
  | 'rect'
  | 'circle'
  | 'select'
  | 'eyedropper'
  | 'undo'
  | 'redo'
  | 'plus'
  | 'minus'
  | 'fit'
  | 'grid'
  | 'image'
  | 'import'
  | 'export'
  | 'folder'
  | 'close'
  | 'check'
  | 'trash'
  | 'flipX'
  | 'flipY'
  | 'rotate'
  | 'help'
  | 'copy'
  | 'arrowDown'
  | 'sort'

const paths: Record<IconName, ReactNode> = {
  pencil: (
    <>
      <path d="M3 13l.9-3.2 6.4-6.4a1.3 1.3 0 0 1 1.9 0l1.4 1.4a1.3 1.3 0 0 1 0 1.9l-6.4 6.4L3 13z" />
      <path d="M9.6 4.6l1.8 1.8" />
    </>
  ),
  eraser: (
    <>
      <path d="M6.4 12.6l-2.9-2.9a1.2 1.2 0 0 1 0-1.7l5.4-5.4a1.2 1.2 0 0 1 1.7 0l2.4 2.4a1.2 1.2 0 0 1 0 1.7l-5.9 5.9H6.4z" />
      <path d="M5.2 7.6l4.4 4.4M6.4 12.6h6.2" />
    </>
  ),
  bucket: (
    <>
      <path d="M7 2.6l5.6 5.6-4.6 4.6a1.4 1.4 0 0 1-2 0L2.4 9.2a1.4 1.4 0 0 1 0-2L7 2.6z" />
      <path d="M4 5.6h8.2" />
      <path d="M13.2 11.2c0 .9-.6 1.5-1.3 1.5s-1.3-.6-1.3-1.5c0-.7 1.3-2.2 1.3-2.2s1.3 1.5 1.3 2.2z" />
    </>
  ),
  line: (
    <>
      <path d="M3.4 12.6L12.6 3.4" />
      <rect x="1.6" y="11" width="3.2" height="3.2" rx="0.4" />
      <rect x="11.2" y="2" width="3.2" height="3.2" rx="0.4" />
    </>
  ),
  rect: <rect x="2.6" y="3.4" width="10.8" height="9.2" rx="0.6" />,
  circle: <circle cx="8" cy="8" r="5.3" />,
  select: (
    <>
      <path d="M3 5.4V3h2.4M10.6 3H13v2.4M13 10.6V13h-2.4M5.4 13H3v-2.4" />
      <path d="M6 8h4" opacity="0.45" />
    </>
  ),
  eyedropper: (
    <>
      <path d="M11.2 2.6l2.2 2.2-1.3 1.3-2.2-2.2 1.3-1.3z" />
      <path d="M9.9 3.9L4 9.8l-.7 2.9 2.9-.7 5.9-5.9" />
    </>
  ),
  undo: (
    <>
      <path d="M5.6 3.8L2.8 6.6l2.8 2.8" />
      <path d="M2.8 6.6h6.4a3.8 3.8 0 0 1 0 7.6H6.4" />
    </>
  ),
  redo: (
    <>
      <path d="M10.4 3.8l2.8 2.8-2.8 2.8" />
      <path d="M13.2 6.6H6.8a3.8 3.8 0 0 0 0 7.6h2.8" />
    </>
  ),
  plus: <path d="M8 3v10M3 8h10" />,
  minus: <path d="M3 8h10" />,
  fit: (
    <>
      <path d="M2.4 6V2.6H6M10 2.6h3.6V6M13.6 10v3.4H10M6 13.4H2.4V10" />
      <rect x="5.6" y="5.6" width="4.8" height="4.8" rx="0.3" />
    </>
  ),
  grid: (
    <>
      <rect x="2.6" y="2.6" width="10.8" height="10.8" rx="0.4" />
      <path d="M6.2 2.6v10.8M9.8 2.6v10.8M2.6 6.2h10.8M2.6 9.8h10.8" opacity="0.55" />
    </>
  ),
  image: (
    <>
      <rect x="2.2" y="3" width="11.6" height="10" rx="0.6" />
      <circle cx="5.8" cy="6.2" r="1.1" />
      <path d="M2.8 11.4l3.4-3.1 2.3 2.1 2-1.9 2.7 2.6" />
    </>
  ),
  import: (
    <>
      <path d="M8 2.4v7.4M5.2 7l2.8 2.8L10.8 7" />
      <path d="M2.8 11.2v2h10.4v-2" />
    </>
  ),
  export: (
    <>
      <path d="M8 9.8V2.4M5.2 5.2L8 2.4l2.8 2.8" />
      <path d="M2.8 11.2v2h10.4v-2" />
    </>
  ),
  folder: (
    <>
      <path d="M2.4 4.4a1 1 0 0 1 1-1h3l1.4 1.8h4.8a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H3.4a1 1 0 0 1-1-1V4.4z" />
    </>
  ),
  close: <path d="M4 4l8 8M12 4l-8 8" />,
  check: <path d="M3 8.4l3.2 3.2L13 4.8" />,
  trash: (
    <>
      <path d="M3 4.6h10M6.2 4.6V3h3.6v1.6M4.4 4.6l.6 8.2h6l.6-8.2" />
      <path d="M6.8 7v3.6M9.2 7v3.6" opacity="0.6" />
    </>
  ),
  flipX: (
    <>
      <path d="M8 2.4v11.2" strokeDasharray="1.5 1.6" />
      <path d="M6.2 4.4L2.6 8l3.6 3.6V4.4zM9.8 4.4L13.4 8l-3.6 3.6V4.4z" />
    </>
  ),
  flipY: (
    <>
      <path d="M2.4 8h11.2" strokeDasharray="1.5 1.6" />
      <path d="M4.4 6.2L8 2.6l3.6 3.6H4.4zM4.4 9.8L8 13.4l3.6-3.6H4.4z" />
    </>
  ),
  rotate: (
    <>
      <path d="M13 8a5 5 0 1 1-1.6-3.7" />
      <path d="M13.2 2.6v3.2H10" />
    </>
  ),
  help: (
    <>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M6.4 6.2a1.7 1.7 0 1 1 2.4 1.5c-.5.3-.8.7-.8 1.3v.3" />
      <circle cx="8" cy="11.4" r="0.55" fill="currentColor" stroke="none" />
    </>
  ),
  copy: (
    <>
      <rect x="5.6" y="5.6" width="7.6" height="7.6" rx="0.6" />
      <path d="M10.4 5.6V3.4a.6.6 0 0 0-.6-.6H3.4a.6.6 0 0 0-.6.6v6.4a.6.6 0 0 0 .6.6h2.2" />
    </>
  ),
  arrowDown: <path d="M8 3v10M4.4 9.4L8 13l3.6-3.6" />,
  sort: <path d="M2.6 4.4h10.8M4.4 8h7.2M6.2 11.6h3.6" />,
}

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName
  size?: number
}

export function Icon({ name, size = 16, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.35}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths[name]}
    </svg>
  )
}
