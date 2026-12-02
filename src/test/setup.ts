import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// With the test files in parallel, a form typed key by key can pass findBy's default 1 s (the
// booked-time test did, measured); trem.FRONT uses the same 5 s.
configure({ asyncUtilTimeout: 5000 })

// jsdom has no layout: SVAR's file manager measures itself with a ResizeObserver.
class NoResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver

afterEach(() => {
  cleanup()
  localStorage.clear()
})
