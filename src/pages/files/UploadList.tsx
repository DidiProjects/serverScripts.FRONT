import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import Typography from '@mui/material/Typography'
import { bytes } from '@/i18n/format'
import type { UploadRow } from './useUploads'

/** Each upload with its progress, speed and what can be done to it. */
export function UploadList({
  rows,
  onPause,
  onResume,
  onCancel,
}: {
  rows: UploadRow[]
  onPause: (id: string) => void
  onResume: (id: string) => void
  onCancel: (id: string) => void
}) {
  if (rows.length === 0) return null
  return (
    <List dense aria-label="Envios">
      {rows.map((row) => {
        const share = row.size ? (row.sent / row.size) * 100 : 100
        return (
          <ListItem key={row.id} sx={{ display: 'grid', gap: 0.5 }} aria-label={`Envio de ${row.name}`}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography sx={{ fontWeight: 700, flex: 1, minWidth: 0 }} noWrap>
                {row.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {row.status === 'done'
                  ? 'Enviado e conferido'
                  : row.status === 'error'
                    ? row.error
                    : `${bytes(row.sent)} de ${bytes(row.size)}${row.status === 'paused' ? ' · pausado' : row.bytesPerSecond ? ` · ${bytes(row.bytesPerSecond)}/s` : ''}`}
              </Typography>
              {row.status === 'sending' && (
                <Button size="small" onClick={() => onPause(row.id)}>
                  Pausar
                </Button>
              )}
              {(row.status === 'paused' || row.status === 'error') && (
                <Button size="small" onClick={() => onResume(row.id)}>
                  Continuar
                </Button>
              )}
              {row.status !== 'done' && (
                <Button size="small" color="error" onClick={() => onCancel(row.id)}>
                  Cancelar
                </Button>
              )}
            </Box>
            <LinearProgress
              variant="determinate"
              value={share}
              color={row.status === 'error' ? 'error' : row.status === 'done' ? 'success' : 'primary'}
              aria-label={`Progresso de ${row.name}`}
            />
          </ListItem>
        )
      })}
    </List>
  )
}
