import { useEffect, useState } from 'react'

/** The time, refreshed every 30 s, for countdowns computed from `ends_at` (the API sends no event
 * per minute). */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}
