import { useState } from 'react'

const SRC = `${import.meta.env.BASE_URL}logo.png`

/** ZHEZGUYS logo with a fallback mark if logo.png is missing. */
export function Logo({ size = 48, className = '' }: { size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span
        className={`inline-grid shrink-0 place-items-center rounded-md bg-royal text-white display ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.42 }}
        aria-label="ZHEZGUYS"
      >
        ZG
      </span>
    )
  }
  return (
    <img
      src={SRC}
      alt="ZHEZGUYS"
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-md object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
