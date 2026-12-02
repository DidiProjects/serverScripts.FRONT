import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import { useState } from 'react'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { type Session, sessionsApi } from '@/services/sessions'

/** The owner's extra actions (roadmap 3.5): one more hour for an open session, and fewer cores for
 * a queued one, which keeps its place in the queue and may start sooner. */
export function SessionActions({ session, onChanged }: { session: Session; onChanged: () => void }) {
  const api = useApi()
  const [error, setError] = useState<string | null>(null)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  async function run(work: () => Promise<unknown>) {
    setError(null)
    try {
      await work()
      onChanged()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  const ready = session.state === 'ready'
  const queued = session.state === 'queued' && session.cpus > 1
  if (!ready && !queued) return null
  return (
    <>
      {ready && <Button onClick={() => void run(() => sessionsApi(api).extend(session.id, 'PT1H'))}>Pedir mais 1 h</Button>}
      {queued && (
        <>
          <Button onClick={(event) => setAnchor(event.currentTarget)}>Pedir tamanho menor</Button>
          <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
            {Array.from({ length: session.cpus - 1 }, (_, i) => session.cpus - 1 - i).map((cpus) => (
              <MenuItem
                key={cpus}
                onClick={() => {
                  setAnchor(null)
                  void run(() => sessionsApi(api).resize(session.id, cpus))
                }}
              >
                {cpus} {cpus === 1 ? 'núcleo' : 'núcleos'}
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
      {error && (
        <Alert severity="error" sx={{ flexBasis: '100%' }}>
          {error}
        </Alert>
      )}
    </>
  )
}
