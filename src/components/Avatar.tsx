import { useEffect, useState } from 'react'
import { backend } from '../lib/backend'

/** Profile photo, or the first letter of the team on the brand blue when there is none. */
export function Avatar({ path, name, size = 32, className = '' }: { path?: string | null; name: string; size?: number; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setUrl(null)
    if (path) backend.avatarUrl(path).then((u) => alive && setUrl(u)).catch(() => {})
    return () => { alive = false }
  }, [path])
  const letter = (name.trim()[0] ?? '?').toUpperCase()
  return url ? (
    <img src={url} alt="" width={size} height={size} className={`shrink-0 rounded-full object-cover ${className}`} style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden="true"
      className={`display grid shrink-0 place-items-center rounded-full bg-royal text-white dark:bg-l3 dark:text-ink ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.46 }}
    >
      {letter}
    </span>
  )
}
