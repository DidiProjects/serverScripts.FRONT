import { useEffect, useRef, useState } from 'react'
import { useShell } from '@/remote/shell'
import { type LiveEvent, streamFor } from '@/services/events'

/** Runs `handler` for the live events of the given types while the screen is open. */
export function useEvents(types: readonly string[], handler: (event: LiveEvent) => void) {
  const shell = useShell()
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  const key = types.join(',')
  useEffect(() => {
    const wanted = new Set(key.split(','))
    return streamFor(shell).subscribe((event) => {
      if (wanted.has(event.type)) latest.current(event)
    })
  }, [shell, key])
}

/** False after the stream has been down for 30 s: screens then reload every 15 s. */
export function useEventsHealthy(): boolean {
  const shell = useShell()
  const [healthy, setHealthy] = useState(true)
  useEffect(() => streamFor(shell).onHealth(setHealthy), [shell])
  return healthy
}

const POLL_MS = 15_000

/** `reload` on each live event of the given types, and every 15 s while the stream is down. */
export function useLive(types: readonly string[], reload: () => void) {
  const healthy = useEventsHealthy()
  useEvents(types, reload)
  useEffect(() => {
    if (healthy) return
    const timer = setInterval(reload, POLL_MS)
    return () => clearInterval(timer)
  }, [healthy, reload])
}

/** What the admin's server, queue, reservations and history screens follow. */
export const ADMIN_LIVE = ['admin.queue_changed'] as const
