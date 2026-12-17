// The Core Values mark from the official rubric: a scalloped gear / flower outline.
const path = (() => {
  const pts: string[] = []
  const n = 160
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const r = 9 + 1.9 * Math.cos(8 * a)
    pts.push(`${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`)
  }
  return `M${pts.join('L')}Z`
})()

export function CoreValuesMark({ size = 20, className = '', title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title && <title>{title}</title>}
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}
