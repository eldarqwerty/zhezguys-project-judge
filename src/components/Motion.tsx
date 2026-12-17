import { useCallback, useEffect, useRef, useState } from 'react'

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * True once the element has scrolled into view (stays true). Always true when disabled.
 * Returns a callback ref, so it also works for elements that mount later (after data loads).
 */
export function useInView<T extends Element>(enabled: boolean): [(el: T | null) => void, boolean] {
  const [el, setEl] = useState<T | null>(null)
  const [seen, setSeen] = useState(!enabled)
  useEffect(() => {
    if (!enabled || seen || !el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      // Fires when the top of the element enters the lower part of the screen; works for very tall blocks too.
      { threshold: 0, rootMargin: '0px 0px -20% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [enabled, seen, el])
  return [setEl, seen]
}

/** Counts from 0 to `value` once, easing out. Renders the final value straight away when `run` is false. */
export function CountUp({ value, run, duration = 900, delay = 0 }: { value: number; run: boolean; duration?: number; delay?: number }) {
  const [n, setN] = useState(run ? 0 : value)
  useEffect(() => {
    if (!run) {
      setN(value)
      return
    }
    let raf = 0
    const start = performance.now() + delay
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / duration))
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, run, duration, delay])
  return <>{n}</>
}

/**
 * Remembers which ids were on screen after the first load. Ids that appear later
 * (a comment someone just posted) are returned as "new", so only they animate in.
 */
export function useNewIds() {
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const track = useCallback((ids: string[]) => {
    if (!seen.current) {
      seen.current = new Set(ids)
      return
    }
    const next = new Set(ids.filter((id) => !seen.current!.has(id)))
    ids.forEach((id) => seen.current!.add(id))
    setFresh(next)
  }, [])
  return { isNew: (id: string) => fresh.has(id), track }
}
