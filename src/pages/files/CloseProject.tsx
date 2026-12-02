import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { type ProjectDetail, projectsApi } from '@/services/projects'

/** "Encerrar projeto", discreet at the end of the page, confirmed by typing the project's
 * identifier (what the API checks): it destroys the files and the key, with no way back. */
export function CloseProject({ project, onClosed }: { project: ProjectDetail; onClosed: () => void }) {
  const api = useApi()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function close() {
    setBusy(true)
    setError(null)
    try {
      await projectsApi(api).close(project.slug)
      onClosed()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <Box>
        <Button size="small" color="error" onClick={() => setOpen(true)}>
          Encerrar projeto
        </Button>
      </Box>
    )
  }
  return (
    <Box
      role="region"
      aria-label="Encerrar projeto"
      sx={{ display: 'grid', gap: 1.5, p: 2, borderRadius: '16px', border: '1px solid', borderColor: 'error.main' }}
    >
      <Typography sx={{ fontWeight: 700 }}>Encerrar {project.name}</Typography>
      <Typography variant="body2">
        Apaga todos os arquivos e a chave de criptografia. Nem os backups poderão ser lidos. Não há volta.
      </Typography>
      <TextField
        size="small"
        label={`Digite ${project.slug} para confirmar`}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button color="error" variant="contained" disabled={typed !== project.slug || busy} onClick={() => void close()}>
          Encerrar e apagar tudo
        </Button>
        <Button
          onClick={() => {
            setOpen(false)
            setTyped('')
            setError(null)
          }}
        >
          Cancelar
        </Button>
      </Box>
    </Box>
  )
}
