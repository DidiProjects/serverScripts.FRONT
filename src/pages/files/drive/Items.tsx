import MoreVert from '@mui/icons-material/MoreVert'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TableSortLabel from '@mui/material/TableSortLabel'
import Typography from '@mui/material/Typography'
import { alpha } from '@mui/material/styles'
import type { DragEvent, KeyboardEvent, MouseEvent } from 'react'
import { bytes, dateTime } from '@/i18n/format'
import { KindIcon } from './KindIcon'
import type { Entry, Sort, SortKey } from './model'

/** What the list and the grid tell the explorer; it decides what each gesture means. */
export interface ItemHandlers {
  onClick: (entry: Entry, event: MouseEvent) => void
  onDoubleClick: (entry: Entry) => void
  onMenu: (entry: Entry, at: { x: number; y: number }) => void
  onToggle: (entry: Entry) => void
  onDragStart: (entry: Entry, event: DragEvent) => void
  onDropOn: (entry: Entry, event: DragEvent) => void
  dropTarget: string | null
  setDropTarget: (path: string | null) => void
}

function dropProps(entry: Entry, h: ItemHandlers) {
  if (entry.type !== 'dir') return {}
  return {
    onDragOver: (event: DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (h.dropTarget !== entry.path) h.setDropTarget(entry.path)
    },
    onDragLeave: () => h.setDropTarget(null),
    onDrop: (event: DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      h.setDropTarget(null)
      h.onDropOn(entry, event)
    },
  }
}

function menuAt(event: MouseEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return { x: box.left, y: box.bottom }
}

const COLUMNS: { key: SortKey; label: string; width?: number | string }[] = [
  { key: 'name', label: 'Nome' },
  { key: 'modified_at', label: 'Modificado', width: 220 },
  { key: 'size', label: 'Tamanho', width: 120 },
]

export function ItemsList({
  entries,
  selected,
  sort,
  onSort,
  locked,
  handlers: h,
  compact,
}: {
  entries: Entry[]
  selected: string[]
  sort: Sort
  onSort: (key: SortKey) => void
  locked: boolean
  handlers: ItemHandlers
  compact: boolean
}) {
  const any = selected.length > 0
  return (
    <Table stickyHeader size="small" aria-label="Itens da pasta" aria-multiselectable="true" sx={{ tableLayout: 'fixed' }}>
      <TableHead>
        <TableRow>
          <TableCell padding="checkbox" sx={{ bgcolor: 'background.paper' }} />
          {COLUMNS.filter((c) => !compact || c.key === 'name').map((c) => (
            <TableCell key={c.key} sx={{ width: c.width, bgcolor: 'background.paper', fontWeight: 700 }}>
              <TableSortLabel
                active={sort.key === c.key}
                direction={sort.key === c.key ? sort.direction : 'asc'}
                onClick={() => onSort(c.key)}
              >
                {c.label}
              </TableSortLabel>
            </TableCell>
          ))}
          <TableCell sx={{ width: 52, bgcolor: 'background.paper' }} />
        </TableRow>
      </TableHead>
      <TableBody>
        {entries.map((entry) => {
          const isSelected = selected.includes(entry.path)
          const isTarget = h.dropTarget === entry.path
          return (
            <TableRow
              key={entry.path}
              hover
              selected={isSelected}
              aria-selected={isSelected}
              data-path={entry.path}
              draggable={!locked}
              onDragStart={(event) => h.onDragStart(entry, event)}
              onClick={(event) => h.onClick(entry, event)}
              onDoubleClick={() => h.onDoubleClick(entry)}
              onContextMenu={(event) => {
                event.preventDefault()
                h.onMenu(entry, { x: event.clientX, y: event.clientY })
              }}
              {...dropProps(entry, h)}
              sx={{
                cursor: 'default',
                userSelect: 'none',
                outline: isTarget ? '2px solid' : 'none',
                outlineColor: 'primary.main',
                outlineOffset: -2,
                '& .row-check': { opacity: any || isSelected ? 1 : 0 },
                '&:hover .row-check': { opacity: 1 },
              }}
            >
              <TableCell padding="checkbox">
                <Checkbox
                  className="row-check"
                  size="small"
                  checked={isSelected}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => h.onToggle(entry)}
                  slotProps={{ input: { 'aria-label': `Selecionar ${entry.name}` } }}
                />
              </TableCell>
              <TableCell>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                  <KindIcon entry={entry} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" noWrap title={entry.name} sx={{ fontWeight: 500 }}>
                      {entry.name}
                    </Typography>
                    {compact && (
                      <Typography variant="caption" color="text.secondary" noWrap component="div">
                        {dateTime(entry.modified_at)}
                        {entry.type === 'file' ? ` · ${bytes(entry.size ?? 0)}` : ''}
                      </Typography>
                    )}
                  </Box>
                </Box>
              </TableCell>
              {!compact && (
                <TableCell>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {dateTime(entry.modified_at)}
                    {entry.modified_by ? ` · ${entry.modified_by}` : ''}
                  </Typography>
                </TableCell>
              )}
              {!compact && (
                <TableCell>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {entry.type === 'file' ? bytes(entry.size ?? 0) : '—'}
                  </Typography>
                </TableCell>
              )}
              <TableCell align="right" sx={{ px: 0.5 }}>
                <IconButton
                  size="small"
                  aria-label={`Mais ações para ${entry.name}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    h.onMenu(entry, menuAt(event))
                  }}
                >
                  <MoreVert fontSize="small" />
                </IconButton>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function Card({ entry, selected, locked, h }: { entry: Entry; selected: boolean; locked: boolean; h: ItemHandlers }) {
  const folder = entry.type === 'dir'
  const isTarget = h.dropTarget === entry.path
  return (
    <ButtonBase
      component="div"
      role="option"
      aria-selected={selected}
      aria-label={entry.name}
      data-path={entry.path}
      draggable={!locked}
      onDragStart={(event: DragEvent) => h.onDragStart(entry, event)}
      onClick={(event: MouseEvent) => h.onClick(entry, event)}
      onDoubleClick={() => h.onDoubleClick(entry)}
      onContextMenu={(event: MouseEvent) => {
        event.preventDefault()
        h.onMenu(entry, { x: event.clientX, y: event.clientY })
      }}
      onKeyDown={(event: KeyboardEvent) => event.key === ' ' && event.preventDefault()}
      {...dropProps(entry, h)}
      sx={(theme) => ({
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        textAlign: 'left',
        borderRadius: '12px',
        overflow: 'hidden',
        border: '1px solid',
        borderColor: selected || isTarget ? 'primary.main' : 'divider',
        bgcolor: selected ? alpha(theme.palette.primary.main, 0.16) : 'action.hover',
        cursor: 'default',
        userSelect: 'none',
        '&:hover': { bgcolor: selected ? alpha(theme.palette.primary.main, 0.22) : 'action.selected' },
      })}
    >
      {!folder && (
        <Box sx={{ height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.paper', m: 1, mb: 0, borderRadius: '8px' }}>
          <KindIcon entry={entry} size={56} />
        </Box>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.5, py: 1.25, minWidth: 0 }}>
        <KindIcon entry={entry} size={20} />
        <Typography variant="body2" noWrap title={entry.name} sx={{ flex: 1, fontWeight: 500 }}>
          {entry.name}
        </Typography>
        <IconButton
          size="small"
          aria-label={`Mais ações para ${entry.name}`}
          onClick={(event) => {
            event.stopPropagation()
            h.onMenu(entry, menuAt(event))
          }}
          sx={{ mr: -0.75 }}
        >
          <MoreVert fontSize="small" />
        </IconButton>
      </Box>
    </ButtonBase>
  )
}

export function ItemsGrid({
  entries,
  selected,
  locked,
  handlers,
}: {
  entries: Entry[]
  selected: string[]
  locked: boolean
  handlers: ItemHandlers
}) {
  const folders = entries.filter((e) => e.type === 'dir')
  const files = entries.filter((e) => e.type === 'file')
  const section = (title: string, list: Entry[], min: number) =>
    list.length > 0 && (
      <Box component="section" aria-label={title} sx={{ display: 'grid', gap: 1.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <Box role="listbox" aria-multiselectable="true" aria-label={title} sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
          {list.map((entry) => (
            <Card key={entry.path} entry={entry} selected={selected.includes(entry.path)} locked={locked} h={handlers} />
          ))}
        </Box>
      </Box>
    )
  return (
    <Box sx={{ display: 'grid', gap: 3, p: { xs: 1.5, sm: 2 } }}>
      {section('Pastas', folders, 200)}
      {section('Arquivos', files, 180)}
    </Box>
  )
}
