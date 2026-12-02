import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { type DragEvent, type ReactNode, useRef, useState } from 'react'
import type { MakeUpload } from '@/services/uploads'
import { UploadList } from './UploadList'
import { useUploads } from './useUploads'

/** "Enviar arquivos" and the drop area around the folder: files go to the folder on screen. */
export function UploadArea({
  slug,
  folder,
  onDone,
  make,
  children,
}: {
  slug: string
  folder: string
  onDone: () => void
  make?: MakeUpload
  children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { rows, add, pause, resume, cancel } = useUploads(slug, onDone, make)

  function dropped(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length) add(files, folder)
  }

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Box>
        <Button variant="outlined" startIcon={<UploadFileOutlined />} onClick={() => input.current?.click()}>
          Enviar arquivos
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label="Arquivos para enviar"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            if (files.length) add(files, folder)
            event.target.value = ''
          }}
        />
      </Box>
      <UploadList rows={rows} onPause={pause} onResume={resume} onCancel={cancel} />
      <Box
        data-testid="drop-area"
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={dropped}
        sx={{ borderRadius: '16px', outline: over ? '2px dashed' : 'none', outlineColor: 'primary.main' }}
      >
        {children}
      </Box>
    </Box>
  )
}
