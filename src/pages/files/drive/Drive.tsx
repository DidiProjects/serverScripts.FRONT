import Add from '@mui/icons-material/Add'
import ArrowBack from '@mui/icons-material/ArrowBack'
import Close from '@mui/icons-material/Close'
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined'
import CreateNewFolderOutlined from '@mui/icons-material/CreateNewFolderOutlined'
import DeleteOutline from '@mui/icons-material/DeleteOutlined'
import DriveFileMoveOutlined from '@mui/icons-material/DriveFileMoveOutlined'
import DriveFileRenameOutline from '@mui/icons-material/DriveFileRenameOutline'
import DriveFolderUploadOutlined from '@mui/icons-material/DriveFolderUploadOutlined'
import FolderOpenOutlined from '@mui/icons-material/FolderOpenOutlined'
import GridViewOutlined from '@mui/icons-material/GridViewOutlined'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import MenuIcon from '@mui/icons-material/Menu'
import NavigateNext from '@mui/icons-material/NavigateNext'
import Search from '@mui/icons-material/Search'
import ViewListOutlined from '@mui/icons-material/ViewListOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Breadcrumbs from '@mui/material/Breadcrumbs'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import Fab from '@mui/material/Fab'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import LinearProgress from '@mui/material/LinearProgress'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { alpha, useTheme } from '@mui/material/styles'
import { type DragEvent, type KeyboardEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { bytes, dateTime } from '@/i18n/format'
import { useShell } from '@/remote/shell'
import { ApiError, useApi } from '@/services/api'
import { type FileItem, type ProjectDetail, type ProjectSummary, projectsApi } from '@/services/projects'
import { useUploads } from '../useUploads'
import { DeleteDialog, MoveDialog, NameDialog } from './Dialogs'
import { droppedItems, foldersOf, type Incoming, pickedFolder } from './dropped'
import { type ItemHandlers, ItemsGrid, ItemsList } from './Items'
import { KindIcon } from './KindIcon'
import { kindOf } from './kinds'
import { canMove, crumbs, type Entry, freeName, join, matching, nameOf, NO_PASSWORD_MANAGER, parentOf, type Sort, type SortKey, sorted } from './model'
import { edge, EMPTY, prune, select, type Selection, step } from './selection'
import { UploadPanel } from './UploadPanel'

const DRAG_TYPE = 'application/x-scripts-paths'
const VIEW_KEY = 'scripts.files.view'
const RAIL = 256

type View = 'list' | 'grid'
type Dialog =
  | { kind: 'new-folder' }
  | { kind: 'rename'; entry: Entry }
  | { kind: 'move'; paths: string[] }
  | { kind: 'delete'; paths: string[] }
  | null
type MenuState = { x: number; y: number; entry: Entry | null } | null

function storedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'
  } catch {
    return 'list'
  }
}

const PREPARING_RETRY_MS = 5000

function message(error: unknown): string {
  return error instanceof ApiError || error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.'
}

/** Arquivos in the shape of Google Drive (INFRA docs/plano/UX-SERVIDOR.md): the projects on a rail
 * with "Novo" and the space used, the folder as a list or a grid, a details pane, menus on right
 * click, drag and drop from the computer and between folders, and Drive's keys. Nothing here opens,
 * previews, downloads or copies a file: content is seen only in an IDE session. */
/** The listing on screen and the folder it belongs to (`at` = project and path). */
type Shown = { at: string; path: string } & ({ items: FileItem[] } | { error: ApiError })

export function Drive({
  projects,
  slug,
  project,
  path,
  onPath,
  onProject,
  onProjectChanged,
  onNewProject,
  sessionButton,
  bands,
  footer,
}: {
  projects: ProjectSummary[]
  slug: string
  project: ProjectDetail | null
  path: string
  onPath: (path: string) => void
  onProject: (slug: string) => void
  onProjectChanged: () => void
  onNewProject?: () => void
  sessionButton: ReactNode
  bands: ReactNode
  footer: ReactNode
}) {
  const api = useApi()
  const shell = useShell()
  const theme = useTheme()
  const narrow = useMediaQuery(theme.breakpoints.down('md'))
  const compact = useMediaQuery(theme.breakpoints.down('sm'))
  const touch = useMediaQuery('(pointer: coarse)')
  const files = useMemo(() => projectsApi(api), [api])

  const [version, setVersion] = useState(0)
  const [view, setView] = useState<View>(storedView)
  const [sort, setSort] = useState<Sort>({ key: 'name', direction: 'asc' })
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<Selection>(EMPTY)
  const [dialog, setDialog] = useState<Dialog>(null)
  // Ctrl+X keeps the paths here; Ctrl+V moves them into the folder open at that moment.
  const [cut, setCut] = useState<string[]>([])
  const [menu, setMenu] = useState<MenuState>(null)
  // What the menu shows stays the last opened one while it fades out: computed from `menu`, a
  // file's menu turned into the folder's for the length of the closing animation.
  const [shown, setShown] = useState<MenuState>(null)
  const openMenu = (next: NonNullable<MenuState>) => {
    setShown(next)
    setMenu(next)
  }
  const [newMenu, setNewMenu] = useState<HTMLElement | null>(null)
  const [details, setDetails] = useState(false)
  const [rail, setRail] = useState(false)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [dropping, setDropping] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)

  const locked = Boolean(project?.lock && project.lock.username !== shell.user.username)
  // Each answer carries the folder it lists. Until the new folder's answer arrives, the last one
  // stays on screen, faded and inert, and nothing navigates: its items were once joined to the new
  // path, so a click in that window opened folders that do not exist.
  const at = `${slug}/${path}`
  const listing = useLoad(
    () =>
      files.files(slug, path).then(
        (page): Shown => ({ at, path, items: page.items }),
        (error: unknown): Shown => ({ at, path, error: error instanceof ApiError ? error : new ApiError('internal_error', 0) }),
      ),
    [files, slug, path, version],
  )
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const shownView = listing.result.state === 'ready' ? listing.result.data : null
  const navigating = shownView !== null && shownView.at !== at
  const listed = shownView && 'items' in shownView ? shownView.items : null
  // A new project, or a new member, waits up to a minute for its folder and group to reach the VM.
  const preparing = shownView !== null && 'error' in shownView && shownView.error.code === 'project_preparing'
  useEffect(() => {
    if (!preparing) return
    const timer = setTimeout(reload, PREPARING_RETRY_MS)
    return () => clearTimeout(timer)
  }, [preparing, shownView, reload])

  const entries = useMemo<Entry[]>(() => {
    if (!shownView || !('items' in shownView)) return []
    const all = shownView.items.map((item) => ({ ...item, path: join(shownView.path, item.name) }))
    return sorted(matching(all, query), sort)
  }, [shownView, query, sort])
  const order = useMemo(() => entries.map((e) => e.path), [entries])
  const current = prune(selection, order)
  const picked = entries.filter((e) => current.paths.includes(e.path))

  const uploads = useUploads(
    slug,
    useCallback(
      (folder: string) => {
        if (folder === path || parentOf(folder) === path) reload()
        onProjectChanged()
      },
      [path, reload, onProjectChanged],
    ),
  )

  const fail = (error: unknown) => shell.notify(message(error), 'error')

  const go = (next: string) => {
    if (navigating) return
    setSelection(EMPTY)
    setQuery('')
    onPath(next)
  }

  /** Files from the computer into `base`: the folders first (they must exist), then each file. */
  async function send(items: Incoming[], base: string) {
    if (items.length === 0) return
    for (const folder of foldersOf(items)) {
      try {
        await files.mkdir(slug, join(base, folder))
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'already_exists')) {
          fail(error)
          return
        }
      }
    }
    // Into the folder on screen, a name already there keeps both, as in Drive (the gateway never
    // writes over a file). Elsewhere the listing is not at hand and the API says "já existe".
    const taken = new Set(base === path && listed && !navigating ? listed.map((i) => i.name) : [])
    const byFolder = new Map<string, File[]>()
    for (const { file, folder } of items) {
      if (!file) continue
      const target = folder ? join(base, folder) : base
      let named = file
      if (!folder && taken.size) {
        const free = freeName(file.name, taken)
        taken.add(free)
        if (free !== file.name) named = new File([file], free, { type: file.type, lastModified: file.lastModified })
      }
      byFolder.set(target, [...(byFolder.get(target) ?? []), named])
    }
    for (const [folder, list] of byFolder) uploads.add(list, folder)
    if (foldersOf(items).length > 0) reload()
  }

  async function act(work: () => Promise<unknown>, done: string): Promise<boolean> {
    try {
      await work()
      shell.notify(done, 'success')
      setDialog(null)
      reload()
      onProjectChanged()
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }

  async function moveTo(paths: string[], to: string): Promise<boolean> {
    if (locked || !canMove(paths, to)) return false
    const label = paths.length === 1 ? `"${nameOf(paths[0])}"` : `${paths.length} itens`
    return act(() => files.move(slug, paths, to), `${label} movido${paths.length === 1 ? '' : 's'} para ${to ? nameOf(to) : project?.name ?? 'o projeto'}.`)
  }

  const openEntry = (entry: Entry) => {
    if (entry.type === 'dir') go(entry.path)
    else shell.notify('Para ver o conteúdo, abra o projeto numa sessão de IDE.', 'info')
  }

  const handlers: ItemHandlers = {
    onClick: (entry, event) => {
      if (touch && !event.ctrlKey && !event.shiftKey && !event.metaKey && current.paths.length === 0) {
        openEntry(entry)
        return
      }
      setSelection(select(current, order, entry.path, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey }))
    },
    onDoubleClick: openEntry,
    onToggle: (entry) => setSelection(select(current, order, entry.path, { toggle: true })),
    onMenu: (entry, at) => {
      if (!current.paths.includes(entry.path)) setSelection(select(EMPTY, order, entry.path))
      openMenu({ ...at, entry })
    },
    onDragStart: (entry, event) => {
      const paths = current.paths.includes(entry.path) ? current.paths : [entry.path]
      if (!current.paths.includes(entry.path)) setSelection(select(EMPTY, order, entry.path))
      event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(paths))
      event.dataTransfer.effectAllowed = 'move'
    },
    onDropOn: (entry, event) => void dropInto(entry.path, event),
    dropTarget,
    setDropTarget,
  }

  async function dropInto(target: string, event: DragEvent) {
    setDropping(false)
    const moved = event.dataTransfer.getData(DRAG_TYPE)
    if (moved) {
      await moveTo(JSON.parse(moved) as string[], target)
      return
    }
    if (event.dataTransfer.types.includes('Files')) await send(await droppedItems(event.dataTransfer), target)
  }

  const selectedPaths = current.paths
  const one = picked.length === 1 ? picked[0] : null

  function onKey(event: KeyboardEvent) {
    if (navigating || dialog || (event.target as HTMLElement).closest('input, textarea')) return
    const ctrl = event.ctrlKey || event.metaKey
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setSelection(step(current, order, event.key === 'ArrowDown' ? 1 : -1, event.shiftKey))
    } else if (event.key === 'Enter' && one) {
      openEntry(one)
    } else if ((event.key === 'Backspace' || (event.altKey && event.key === 'ArrowUp')) && path) {
      event.preventDefault()
      go(parentOf(path))
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setSelection(edge(current, order, event.key === 'End', event.shiftKey))
    } else if (ctrl && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      setSelection({ paths: order, anchor: order[0] ?? null })
    } else if (ctrl && event.key.toLowerCase() === 'x' && selectedPaths.length && !locked) {
      event.preventDefault()
      setCut(selectedPaths)
      const label = selectedPaths.length === 1 ? `"${nameOf(selectedPaths[0])}" recortado` : `${selectedPaths.length} itens recortados`
      shell.notify(`${label}. Abra a pasta de destino e use Ctrl+V.`, 'info')
    } else if (ctrl && event.key.toLowerCase() === 'v' && cut.length && !locked) {
      event.preventDefault()
      if (!canMove(cut, path)) {
        shell.notify('Abra outra pasta para colar: os itens já estão aqui ou seriam colados dentro deles mesmos.', 'info')
        return
      }
      const moving = cut
      void moveTo(moving, path).then((moved) => moved && setCut((now) => (now === moving ? [] : now)))
    } else if (event.key === 'Escape') {
      setSelection(EMPTY)
    } else if (event.key === 'Delete' && selectedPaths.length && !locked) {
      setDialog({ kind: 'delete', paths: selectedPaths })
    } else if (event.key === 'F2' && one && !locked) {
      event.preventDefault()
      setDialog({ kind: 'rename', entry: one })
    }
  }

  const used = project?.disk.used ?? 0
  const quota = project?.disk.quota ?? 0

  const newItems = (close: () => void) => [
    <MenuItem key="folder" onClick={() => (close(), setDialog({ kind: 'new-folder' }))}>
      <ListItemIcon>
        <CreateNewFolderOutlined fontSize="small" />
      </ListItemIcon>
      <ListItemText>Nova pasta</ListItemText>
    </MenuItem>,
    <Divider key="d" />,
    <MenuItem key="files" onClick={() => (close(), fileInput.current?.click())}>
      <ListItemIcon>
        <CloudUploadOutlined fontSize="small" />
      </ListItemIcon>
      <ListItemText>Enviar arquivos</ListItemText>
    </MenuItem>,
    <MenuItem key="dir" onClick={() => (close(), folderInput.current?.click())}>
      <ListItemIcon>
        <DriveFolderUploadOutlined fontSize="small" />
      </ListItemIcon>
      <ListItemText>Enviar pasta</ListItemText>
    </MenuItem>,
  ]

  const railContent = (
    <Box sx={{ width: RAIL, height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: 2, boxSizing: 'border-box' }}>
      <Button
        variant="contained"
        size="large"
        startIcon={<Add />}
        onClick={(event) => setNewMenu(event.currentTarget)}
        sx={{ alignSelf: 'flex-start', borderRadius: '16px', px: 3, py: 1.5, boxShadow: 2 }}
        aria-haspopup="menu"
      >
        Novo
      </Button>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pl: 1.5 }}>
          <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700 }}>
            Projetos
          </Typography>
          {onNewProject && (
            <Tooltip title="Novo projeto">
              <IconButton size="small" aria-label="Novo projeto" disabled={navigating} onClick={() => (setRail(false), onNewProject())}>
                <Add fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
        <Box component="nav" aria-label="Projetos" sx={{ display: 'grid', gap: 0.25 }}>
          {projects.map((p) => {
            const active = p.slug === slug
            return (
              <Button
                key={p.slug}
                disabled={navigating}
                onClick={() => {
                  setRail(false)
                  if (!active) onProject(p.slug)
                  else go('')
                }}
                startIcon={<FolderOpenOutlined />}
                aria-current={active ? 'page' : undefined}
                sx={{
                  justifyContent: 'flex-start',
                  borderRadius: '999px',
                  px: 2,
                  color: active ? 'primary.main' : 'text.primary',
                  bgcolor: active ? alpha(theme.palette.primary.main, 0.14) : 'transparent',
                  fontWeight: active ? 700 : 500,
                  textTransform: 'none',
                }}
              >
                <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.name}
                </Box>
              </Button>
            )
          })}
        </Box>
      </Box>
      {project && quota > 0 && (
        <Box sx={{ px: 1 }} aria-label="Espaço do projeto">
          <LinearProgress
            variant="determinate"
            value={Math.min(100, (used / quota) * 100)}
            color={used / quota > 0.9 ? 'warning' : 'primary'}
            sx={{ height: 6, borderRadius: '999px', mb: 1 }}
            aria-label="Espaço usado"
          />
          <Typography variant="caption" color="text.secondary">
            {bytes(used)} de {bytes(quota)} usados
          </Typography>
        </Box>
      )}
    </Box>
  )

  const bulk = selectedPaths.length > 0
  const total = listed?.length ?? 0

  return (
    <Box
      // flex: 1 fills a full-bleed page (the shell's main is a flex column of the viewport's
      // height); the min height fills the screen under a shell that does not know full bleed.
      sx={{ display: 'flex', flex: 1, minHeight: 'calc(100dvh - 140px)', bgcolor: 'background.default', position: 'relative' }}
      onKeyDown={onKey}
    >
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        aria-label="Arquivos para enviar"
        onChange={(event) => {
          void send(Array.from(event.target.files ?? []).map((file) => ({ file, folder: '' })), path)
          event.target.value = ''
        }}
      />
      <input
        ref={folderInput}
        type="file"
        hidden
        aria-label="Pasta para enviar"
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(event) => {
          void send(pickedFolder(event.target.files ?? []), path)
          event.target.value = ''
        }}
      />

      {narrow ? (
        <Drawer open={rail} onClose={() => setRail(false)}>
          {railContent}
        </Drawer>
      ) : (
        <Box component="aside" sx={{ flexShrink: 0 }}>
          {railContent}
        </Box>
      )}
      <Menu anchorEl={newMenu} open={Boolean(newMenu)} onClose={() => setNewMenu(null)}>
        {newItems(() => setNewMenu(null))}
      </Menu>

      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          m: { xs: 0, md: 1 },
          ml: { md: 0 },
          bgcolor: 'background.paper',
          borderRadius: { xs: 0, md: '16px' },
          overflow: 'hidden',
          border: { md: '1px solid' },
          borderColor: { md: 'divider' },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: { xs: 1, sm: 2 }, pt: 1.5, pb: 1, flexWrap: 'wrap' }}>
          {narrow && (
            <IconButton aria-label="Projetos e espaço" onClick={() => setRail(true)}>
              <MenuIcon />
            </IconButton>
          )}
          <TextField
            size="small"
            placeholder="Buscar nesta pasta"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            slotProps={{
              htmlInput: { 'aria-label': 'Buscar nesta pasta', autoComplete: 'off', ...NO_PASSWORD_MANAGER },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search />
                  </InputAdornment>
                ),
                endAdornment: query ? (
                  <InputAdornment position="end">
                    <IconButton size="small" aria-label="Limpar busca" onClick={() => setQuery('')}>
                      <Close fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
                sx: { borderRadius: '999px', bgcolor: 'action.hover', '& fieldset': { border: 'none' } },
              },
            }}
            sx={{ flex: 1, minWidth: 180, maxWidth: 720 }}
          />
          <Box sx={{ flex: { md: 1 } }} />
          {sessionButton}
        </Box>
        {bands}

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: { xs: 1, sm: 2 }, minHeight: 52, borderBottom: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: 1, minWidth: 0 }}>
              <Tooltip title="Pasta de cima">
                <span>
                  <IconButton size="small" aria-label="Pasta de cima" disabled={!path || navigating} onClick={() => go(parentOf(path))}>
                    <ArrowBack fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Breadcrumbs separator={<NavigateNext fontSize="small" />} aria-label="Caminho" sx={{ minWidth: 0, '& ol': { flexWrap: 'nowrap' }, '& li': { minWidth: 0 } }}>
                {[{ name: project?.name ?? slug, path: '' }, ...crumbs(path)].map((c, i, all) => {
                  const last = i === all.length - 1
                  return (
                    <Button
                      key={c.path || '/'}
                      size="small"
                      color="inherit"
                      disabled={navigating}
                      onClick={() => !last && go(c.path)}
                      aria-current={last ? 'location' : undefined}
                      onDragOver={(event) => {
                        if (event.dataTransfer.types.includes(DRAG_TYPE) || event.dataTransfer.types.includes('Files')) event.preventDefault()
                      }}
                      onDrop={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        void dropInto(c.path, event)
                      }}
                      sx={{
                        textTransform: 'none',
                        fontSize: last ? 20 : 16,
                        fontWeight: last ? 500 : 400,
                        borderRadius: '999px',
                        px: 1.25,
                        maxWidth: 260,
                        color: last ? 'text.primary' : 'text.secondary',
                        cursor: last ? 'default' : 'pointer',
                      }}
                    >
                      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.name}
                      </Box>
                    </Button>
                  )
                })}
              </Breadcrumbs>
            </Box>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={view}
            onChange={(_, value: View | null) => {
              if (!value) return
              setView(value)
              try {
                localStorage.setItem(VIEW_KEY, value)
              } catch {
                // A browser without storage only forgets the choice.
              }
            }}
            aria-label="Exibição"
            sx={{ '& .MuiToggleButton-root': { borderRadius: '999px', px: 1.25 } }}
          >
            <ToggleButton value="list" aria-label="Lista">
              <ViewListOutlined fontSize="small" />
            </ToggleButton>
            <ToggleButton value="grid" aria-label="Grade">
              <GridViewOutlined fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title="Detalhes">
            <IconButton aria-label="Detalhes" aria-pressed={details} color={details ? 'primary' : 'default'} onClick={() => setDetails((v) => !v)}>
              <InfoOutlined />
            </IconButton>
          </Tooltip>
        </Box>
        {/* Always this height: appearing only with a selection, the bar pushed every item down
            (a click jumped the row under the pointer). Without a selection it shows the count. */}
        <Box sx={{ px: { xs: 1, sm: 2 }, height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}>
          {!bulk && (
            <Typography variant="body2" color="text.secondary" sx={{ px: 1 }}>
              {listed
                ? `${entries.length} ${entries.length === 1 ? 'item' : 'itens'}${query ? ` com "${query}"` : ''}`
                : ''}
            </Typography>
          )}
          {bulk && (
            <Box role="toolbar" aria-label="Itens selecionados" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0, bgcolor: 'action.hover', borderRadius: '999px', px: 1, py: 0.25 }}>
              <Tooltip title="Limpar seleção">
                <IconButton size="small" aria-label="Limpar seleção" onClick={() => setSelection(EMPTY)}>
                  <Close fontSize="small" />
                </IconButton>
              </Tooltip>
              <Typography variant="body2" sx={{ fontWeight: 700, mr: 1 }} noWrap>
                {selectedPaths.length} {selectedPaths.length === 1 ? 'selecionado' : 'selecionados'}
              </Typography>
              {!locked && (
                <>
                  <Tooltip title="Mover">
                    <IconButton size="small" aria-label="Mover" onClick={() => setDialog({ kind: 'move', paths: selectedPaths })}>
                      <DriveFileMoveOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {one && (
                    <Tooltip title="Renomear">
                      <IconButton size="small" aria-label="Renomear" onClick={() => setDialog({ kind: 'rename', entry: one })}>
                        <DriveFileRenameOutline fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Apagar">
                    <IconButton size="small" aria-label="Apagar" onClick={() => setDialog({ kind: 'delete', paths: selectedPaths })}>
                      <DeleteOutline fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </>
              )}
            </Box>
          )}
        </Box>

        <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
          <Box
            tabIndex={0}
            aria-label={`Conteúdo de ${path ? nameOf(path) : project?.name ?? slug}`}
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelection(EMPTY)
            }}
            onContextMenu={(event) => {
              if ((event.target as HTMLElement).closest('[data-path]')) return
              event.preventDefault()
              setSelection(EMPTY)
              openMenu({ x: event.clientX, y: event.clientY, entry: null })
            }}
            onDragOver={(event) => {
              const ours = event.dataTransfer.types.includes(DRAG_TYPE)
              if (!ours && event.dataTransfer.types.includes('Files')) {
                event.preventDefault()
                if (!dropping) setDropping(true)
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (!navigating) void dropInto(path, event)
            }}
            sx={{ flex: 1, minWidth: 0, overflow: 'auto', position: 'relative', outline: 'none' }}
          >
            {listing.result.state === 'loading' && (
              <Box sx={{ p: 2, display: 'grid', gap: 1 }}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} variant="rounded" height={36} />
                ))}
              </Box>
            )}
            {navigating && (
              <LinearProgress aria-label="Abrindo pasta" sx={{ position: 'sticky', top: 0, zIndex: 1, height: 3, mb: '-3px' }} />
            )}
            <Box
              inert={navigating}
              aria-busy={navigating}
              sx={{ opacity: navigating ? 0.45 : 1, transition: 'opacity 150ms', minHeight: '100%' }}
            >
              {preparing && (
                <Box role="status" sx={{ display: 'grid', placeItems: 'center', textAlign: 'center', gap: 1.5, py: 10, px: 2 }}>
                  <CircularProgress size={32} />
                  <Typography variant="h6">Preparando o projeto…</Typography>
                  <Typography color="text.secondary">Os arquivos aparecem aqui em instantes.</Typography>
                </Box>
              )}
              {shownView && 'error' in shownView && !preparing && (
                <Alert severity="error" sx={{ m: 2 }}>
                  {shownView.error.message}
                </Alert>
              )}
              {listed && entries.length === 0 && (
                <Box sx={{ display: 'grid', placeItems: 'center', textAlign: 'center', gap: 1, py: 10, px: 2, pointerEvents: 'none' }}>
                  <CloudUploadOutlined sx={{ fontSize: 72, color: 'text.disabled' }} />
                  <Typography variant="h6">{query ? 'Nada com esse nome aqui' : 'Pasta vazia'}</Typography>
                  {!query && <Typography color="text.secondary">Arraste arquivos ou pastas para cá, ou use "Novo".</Typography>}
                </Box>
              )}
              {entries.length > 0 &&
                (view === 'list' ? (
                  <ItemsList
                    entries={entries}
                    selected={selectedPaths}
                    sort={sort}
                    onSort={(key: SortKey) =>
                      setSort((s) => ({ key, direction: s.key === key && s.direction === 'asc' ? 'desc' : 'asc' }))
                    }
                    locked={locked}
                    handlers={handlers}
                    compact={compact}
                  />
                ) : (
                  <ItemsGrid entries={entries} selected={selectedPaths} locked={locked} handlers={handlers} />
                ))}
            </Box>
            {dropping && (
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  inset: 8,
                  borderRadius: '16px',
                  border: '2px dashed',
                  borderColor: 'primary.main',
                  bgcolor: alpha(theme.palette.primary.main, 0.08),
                  display: 'grid',
                  placeItems: 'center',
                  pointerEvents: 'none',
                }}
              >
                <Typography sx={{ fontWeight: 700, color: 'primary.main' }}>
                  Solte para enviar a {path ? nameOf(path) : project?.name ?? 'o projeto'}
                </Typography>
              </Box>
            )}
          </Box>
          {details && (
            <Details
              entry={one}
              count={picked.length}
              total={total}
              folder={path ? nameOf(path) : project?.name ?? slug}
              project={project}
              onClose={() => setDetails(false)}
              asDrawer={narrow}
            />
          )}
        </Box>
        {footer}
      </Box>

      {narrow && (
        <Fab color="primary" aria-label="Novo" onClick={(event) => setNewMenu(event.currentTarget)} sx={{ position: 'fixed', right: 16, bottom: 16 }}>
          <Add />
        </Fab>
      )}

      <Menu
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={menu ? { top: menu.y, left: menu.x } : undefined}
        slotProps={{ list: { dense: true, 'aria-label': shown?.entry ? `Ações para ${shown.entry.name}` : 'Ações da pasta' } }}
      >
        {shown?.entry
          ? [
              shown.entry.type === 'dir' && selectedPaths.length <= 1 && (
                <MenuItem key="open" onClick={() => (setMenu(null), go(shown.entry!.path))}>
                  <ListItemIcon>
                    <FolderOpenOutlined fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>Abrir</ListItemText>
                </MenuItem>
              ),
              !locked && selectedPaths.length <= 1 && (
                <MenuItem key="rename" onClick={() => (setMenu(null), setDialog({ kind: 'rename', entry: shown.entry! }))}>
                  <ListItemIcon>
                    <DriveFileRenameOutline fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>Renomear</ListItemText>
                  <Typography variant="body2" color="text.secondary" sx={{ ml: 2 }}>
                    F2
                  </Typography>
                </MenuItem>
              ),
              !locked && (
                <MenuItem key="move" onClick={() => (setMenu(null), setDialog({ kind: 'move', paths: selectedPaths.length ? selectedPaths : [shown.entry!.path] }))}>
                  <ListItemIcon>
                    <DriveFileMoveOutlined fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>Mover para…</ListItemText>
                </MenuItem>
              ),
              <MenuItem key="info" onClick={() => (setMenu(null), setDetails(true))}>
                <ListItemIcon>
                  <InfoOutlined fontSize="small" />
                </ListItemIcon>
                <ListItemText>Detalhes</ListItemText>
              </MenuItem>,
              !locked && <Divider key="d" />,
              !locked && (
                <MenuItem key="delete" onClick={() => (setMenu(null), setDialog({ kind: 'delete', paths: selectedPaths.length ? selectedPaths : [shown.entry!.path] }))}>
                  <ListItemIcon>
                    <DeleteOutline fontSize="small" color="error" />
                  </ListItemIcon>
                  <ListItemText sx={{ color: 'error.main' }}>Apagar</ListItemText>
                  <Typography variant="body2" color="text.secondary" sx={{ ml: 2 }}>
                    Del
                  </Typography>
                </MenuItem>
              ),
              locked && (
                <MenuItem key="locked" disabled sx={{ whiteSpace: 'normal', maxWidth: 280 }}>
                  <ListItemText secondary="Renomear, mover e apagar voltam quando a sessão de quem está no projeto terminar." />
                </MenuItem>
              ),
            ]
          : newItems(() => setMenu(null))}
      </Menu>

      {dialog?.kind === 'new-folder' && (
        <NameDialog
          title="Nova pasta"
          initial="Pasta sem nome"
          action="Criar"
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await act(() => files.mkdir(slug, join(path, name)), `Pasta "${name}" criada.`)
          }}
        />
      )}
      {dialog?.kind === 'rename' && (
        <NameDialog
          title="Renomear"
          initial={dialog.entry.name}
          action="OK"
          onClose={() => setDialog(null)}
          onSubmit={(name) =>
            name === dialog.entry.name
              ? Promise.resolve(setDialog(null))
              : act(() => files.rename(slug, dialog.entry.path, name), `"${dialog.entry.name}" agora é "${name}".`).then(() => {
                  // As in Drive, the renamed item stays picked (it shows once the folder reloads).
                  const renamed = join(parentOf(dialog.entry.path), name)
                  setSelection({ paths: [renamed], anchor: renamed })
                })
          }
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          paths={dialog.paths}
          folders={entries.filter((e) => e.type === 'dir' && dialog.paths.includes(e.path)).length}
          onClose={() => setDialog(null)}
          onConfirm={() =>
            act(
              () => files.remove(slug, dialog.paths),
              dialog.paths.length === 1 ? `"${nameOf(dialog.paths[0])}" apagado.` : `${dialog.paths.length} itens apagados.`,
            ).then(() => setSelection(EMPTY))
          }
        />
      )}
      {dialog?.kind === 'move' && (
        <MoveDialog
          slug={slug}
          projectName={project?.name ?? slug}
          paths={dialog.paths}
          start={path}
          onClose={() => setDialog(null)}
          onMove={(to) => moveTo(dialog.paths, to).then(() => setSelection(EMPTY))}
        />
      )}

      <UploadPanel rows={uploads.rows} onPause={uploads.pause} onResume={uploads.resume} onCancel={uploads.cancel} onClear={uploads.clear} />
    </Box>
  )
}

/** The details pane: what can be known without reading a file. */
function Details({
  entry,
  count,
  total,
  folder,
  project,
  onClose,
  asDrawer,
}: {
  entry: Entry | null
  count: number
  total: number
  folder: string
  project: ProjectDetail | null
  onClose: () => void
  asDrawer: boolean
}) {
  const rows: [string, string][] = entry
    ? [
        ['Tipo', kindOf(entry).label],
        ...(entry.type === 'file' ? ([['Tamanho', bytes(entry.size ?? 0)]] as [string, string][]) : []),
        ['Modificado', dateTime(entry.modified_at)],
        ...(entry.modified_by ? ([['Por', entry.modified_by]] as [string, string][]) : []),
      ]
    : project
      ? [
          ['Itens nesta pasta', String(total)],
          ['Projeto', project.kind === 'individual' ? 'Individual' : `Equipe com ${project.members.length} ${project.members.length === 1 ? 'pessoa' : 'pessoas'}`],
          ['Último uso', dateTime(project.last_used_at)],
          ['Apagado por falta de uso em', dateTime(project.expires_at)],
        ]
      : []
  const body = (
    <Box component="aside" aria-label="Detalhes" sx={{ width: { xs: '86vw', sm: 320 }, maxWidth: 360, p: 2, display: 'grid', gap: 2, alignContent: 'start' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        {entry ? <KindIcon entry={entry} size={28} /> : <FolderOpenOutlined sx={{ color: 'text.secondary' }} />}
        <Typography sx={{ flex: 1, fontWeight: 700, wordBreak: 'break-word' }}>
          {entry ? entry.name : count > 1 ? `${count} itens selecionados` : folder}
        </Typography>
        <IconButton size="small" aria-label="Fechar detalhes" onClick={onClose}>
          <Close fontSize="small" />
        </IconButton>
      </Box>
      {entry?.type === 'file' && (
        <Box sx={{ height: 140, borderRadius: '12px', bgcolor: 'action.hover', display: 'grid', placeItems: 'center' }}>
          <KindIcon entry={entry} size={64} />
        </Box>
      )}
      {count <= 1 && (
        <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5 }}>
          {rows.map(([k, v]) => (
            <Box key={k}>
              <Typography component="dt" variant="caption" color="text.secondary">
                {k}
              </Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                {v}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
      {entry?.type === 'file' && (
        <Typography variant="caption" color="text.secondary">
          Para ver o conteúdo, abra o projeto numa sessão de IDE.
        </Typography>
      )}
    </Box>
  )
  return asDrawer ? (
    <Drawer anchor="right" open onClose={onClose}>
      {body}
    </Drawer>
  ) : (
    <Box sx={{ borderLeft: 1, borderColor: 'divider', overflowY: 'auto', flexShrink: 0 }}>{body}</Box>
  )
}
