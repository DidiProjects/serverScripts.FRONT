import CheckCircle from '@mui/icons-material/CheckCircle'
import Close from '@mui/icons-material/Close'
import ErrorOutline from '@mui/icons-material/ErrorOutlined'
import ExpandLess from '@mui/icons-material/ExpandLess'
import ExpandMore from '@mui/icons-material/ExpandMore'
import Pause from '@mui/icons-material/Pause'
import PlayArrow from '@mui/icons-material/PlayArrow'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { bytes } from '@/i18n/format'
import type { UploadRow } from '../useUploads'
import { KindIcon } from './KindIcon'

function headline(rows: UploadRow[]): string {
  const sending = rows.filter((r) => r.status === 'sending' || r.status === 'paused').length
  const failed = rows.filter((r) => r.status === 'error').length
  if (sending) return `Enviando ${sending} ${sending === 1 ? 'item' : 'itens'}`
  if (failed) return `${failed} ${failed === 1 ? 'envio falhou' : 'envios falharam'}`
  return `${rows.length} ${rows.length === 1 ? 'envio concluído' : 'envios concluídos'}`
}

/** Drive's upload box, bottom right: one line per file, the box collapsible, closed when done. */
export function UploadPanel({
  rows,
  onPause,
  onResume,
  onCancel,
  onClear,
}: {
  rows: UploadRow[]
  onPause: (id: string) => void
  onResume: (id: string) => void
  onCancel: (id: string) => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(true)
  if (rows.length === 0) return null
  const busy = rows.some((r) => r.status === 'sending' || r.status === 'paused')
  return (
    <Paper
      elevation={8}
      role="region"
      aria-label="Envios"
      sx={{
        position: 'fixed',
        right: { xs: 8, sm: 24 },
        bottom: { xs: 8, sm: 24 },
        width: { xs: 'calc(100vw - 16px)', sm: 380 },
        zIndex: (theme) => theme.zIndex.snackbar,
        borderRadius: '12px',
        overflow: 'hidden',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.25, bgcolor: 'action.hover' }}>
        <Typography sx={{ flex: 1, fontWeight: 700 }}>{headline(rows)}</Typography>
        <IconButton size="small" aria-label={open ? 'Recolher envios' : 'Mostrar envios'} onClick={() => setOpen((v) => !v)}>
          {open ? <ExpandMore /> : <ExpandLess />}
        </IconButton>
        {!busy && (
          <IconButton size="small" aria-label="Fechar envios" onClick={onClear}>
            <Close />
          </IconButton>
        )}
      </Box>
      <Collapse in={open}>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, maxHeight: 280, overflowY: 'auto' }}>
          {rows.map((row) => {
            const share = row.size ? Math.round((row.sent / row.size) * 100) : 100
            return (
              <Box
                component="li"
                key={row.id}
                aria-label={`Envio de ${row.name}`}
                sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1, '&:hover .upload-actions': { opacity: 1 } }}
              >
                <KindIcon entry={{ name: row.name, type: 'file' }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap title={row.name}>
                    {row.name}
                  </Typography>
                  <Typography variant="caption" color={row.status === 'error' ? 'error' : 'text.secondary'} noWrap>
                    {row.status === 'error'
                      ? row.error
                      : row.status === 'done'
                        ? `Enviado e conferido · ${bytes(row.size)}`
                        : row.status === 'paused'
                          ? `pausado · ${bytes(row.sent)} de ${bytes(row.size)}`
                          : `${bytes(row.sent)} de ${bytes(row.size)}${row.bytesPerSecond > 0 ? ` · ${bytes(row.bytesPerSecond)}/s` : ''}`}
                  </Typography>
                </Box>
                <Box className="upload-actions" sx={{ display: 'flex', opacity: { xs: 1, md: row.status === 'sending' ? 0 : 1 } }}>
                  {row.status === 'sending' && (
                    <Tooltip title="Pausar">
                      <IconButton size="small" aria-label="Pausar" onClick={() => onPause(row.id)}>
                        <Pause fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {(row.status === 'paused' || row.status === 'error') && (
                    <Tooltip title="Continuar">
                      <IconButton size="small" aria-label="Continuar" onClick={() => onResume(row.id)}>
                        <PlayArrow fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {row.status !== 'done' && (
                    <Tooltip title="Cancelar">
                      <IconButton size="small" aria-label="Cancelar" onClick={() => onCancel(row.id)}>
                        <Close fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </Box>
                {row.status === 'done' && <CheckCircle color="success" aria-hidden="true" />}
                {row.status === 'error' && <ErrorOutline color="error" aria-hidden="true" />}
                {(row.status === 'sending' || row.status === 'paused') && (
                  <CircularProgress size={22} variant="determinate" value={share} aria-label={`${share}%`} />
                )}
              </Box>
            )
          })}
        </Box>
      </Collapse>
    </Paper>
  )
}
