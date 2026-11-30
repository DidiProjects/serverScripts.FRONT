import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import type { Runtime } from '@/services/newSession'

const NAMES: Record<Runtime, string> = { r: 'R', python: 'Python', node: 'Node' }

/** A runtime's packages for this session: add (an optional version, as the installer takes it),
 * remove, or go back to the project's list. */
export function PackageList({
  runtime,
  packages,
  original,
  onChange,
}: {
  runtime: Runtime
  packages: string[]
  original: string[]
  onChange: (packages: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const name = draft.trim()
    if (name && !packages.includes(name)) onChange([...packages, name])
    setDraft('')
  }
  const changed = packages.join() !== original.join()
  return (
    <Box sx={{ display: 'grid', gap: 1 }} role="group" aria-label={`Pacotes ${NAMES[runtime]}`}>
      <Typography variant="subtitle1">Pacotes {NAMES[runtime]}</Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {packages.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Nenhum.
          </Typography>
        )}
        {packages.map((name) => (
          <Chip key={name} label={name} onDelete={() => onChange(packages.filter((p) => p !== name))} />
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          label={`Adicionar pacote ${NAMES[runtime]}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
          sx={{ maxWidth: 280 }}
        />
        <Button onClick={add}>Adicionar</Button>
        {changed && <Button onClick={() => onChange(original)}>Restaurar padrão</Button>}
      </Box>
    </Box>
  )
}
