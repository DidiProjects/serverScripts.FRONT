import {
  mdiAlert,
  mdiArrowLeft,
  mdiCalendar,
  mdiCheck,
  mdiChevronDoubleLeft,
  mdiChevronDoubleRight,
  mdiChevronDown,
  mdiChevronLeft,
  mdiChevronRight,
  mdiChevronUp,
  mdiClockOutline,
  mdiClose,
  mdiCodeBraces,
  mdiContentCopy,
  mdiContentCut,
  mdiContentPaste,
  mdiDelete,
  mdiDeleteOutline,
  mdiDotsHorizontal,
  mdiDotsVertical,
  mdiDownload,
  mdiEyeOutline,
  mdiFileDocumentOutline,
  mdiFileMultipleOutline,
  mdiFileOutline,
  mdiFilePdfBox,
  mdiFilePlusOutline,
  mdiFileUploadOutline,
  mdiFolder,
  mdiFolderPlusOutline,
  mdiFolderZipOutline,
  mdiImageOutline,
  mdiLanguageMarkdownOutline,
  mdiLanguagePython,
  mdiLanguageR,
  mdiLoading,
  mdiMagnify,
  mdiNotebookOutline,
  mdiPencil,
  mdiPencilOutline,
  mdiPlus,
  mdiTable,
  mdiViewColumn,
  mdiViewGrid,
  mdiViewSequential,
} from '@mdi/js'

// SVAR draws its icons with the `wxi-*` font from cdn.svar.dev. The portal loads nothing from a
// third party, so each class used by the file manager becomes the same MDI glyph as a CSS mask.
const GLYPHS: Record<string, string> = {
  'wxi-alert': mdiAlert,
  'wxi-angle-dbl-left': mdiChevronDoubleLeft,
  'wxi-angle-dbl-right': mdiChevronDoubleRight,
  'wxi-angle-down': mdiChevronDown,
  'wxi-angle-left': mdiChevronLeft,
  'wxi-angle-right': mdiChevronRight,
  'wxi-angle-up': mdiChevronUp,
  'wxi-arrow-left': mdiArrowLeft,
  'wxi-calendar': mdiCalendar,
  'wxi-check': mdiCheck,
  'wxi-clock': mdiClockOutline,
  'wxi-close': mdiClose,
  'wxi-content-copy': mdiContentCopy,
  'wxi-content-cut': mdiContentCut,
  'wxi-content-paste': mdiContentPaste,
  'wxi-delete': mdiDelete,
  'wxi-delete-outline': mdiDeleteOutline,
  'wxi-dots-h': mdiDotsHorizontal,
  'wxi-dots-v': mdiDotsVertical,
  'wxi-download': mdiDownload,
  'wxi-edit': mdiPencil,
  'wxi-edit-outline': mdiPencilOutline,
  'wxi-eye': mdiEyeOutline,
  'wxi-file': mdiFileOutline,
  'wxi-file-multiple-outline': mdiFileMultipleOutline,
  'wxi-folder': mdiFolder,
  'wxi-loading': mdiLoading,
  'wxi-plus': mdiPlus,
  'wxi-search': mdiMagnify,
  'wxi-spin': mdiLoading,
  'wxi-view-column': mdiViewColumn,
  'wxi-view-grid': mdiViewGrid,
  'wxi-view-sequential': mdiViewSequential,
  'mdi-file-plus-outline': mdiFilePlusOutline,
  'mdi-file-upload-outline': mdiFileUploadOutline,
  'mdi-folder-plus-outline': mdiFolderPlusOutline,
}

function svg(path: string, fill = '#000'): string {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${fill}" d="${path}"/></svg>`,
  )}`
}

export const ICONS_CSS = Object.entries(GLYPHS)
  .map(
    ([name, path]) =>
      `.${name}::before{content:"";display:inline-block;width:1em;height:1em;vertical-align:-0.125em;` +
      `background-color:currentColor;-webkit-mask:url("${svg(path)}") center/contain no-repeat;` +
      `mask:url("${svg(path)}") center/contain no-repeat}`,
  )
  .join('\n')

const KINDS: { exts: string[]; path: string; color: string }[] = [
  { exts: ['py'], path: mdiLanguagePython, color: '#3572a5' },
  { exts: ['r', 'rmd', 'qmd', 'rds', 'rdata'], path: mdiLanguageR, color: '#276dc3' },
  { exts: ['ipynb'], path: mdiNotebookOutline, color: '#e46e2e' },
  { exts: ['csv', 'tsv', 'xls', 'xlsx', 'parquet', 'feather'], path: mdiTable, color: '#1e8e5a' },
  { exts: ['md'], path: mdiLanguageMarkdownOutline, color: '#5c6370' },
  { exts: ['txt', 'log', 'doc', 'docx'], path: mdiFileDocumentOutline, color: '#5c6370' },
  { exts: ['pdf'], path: mdiFilePdfBox, color: '#d93025' },
  { exts: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'tif', 'tiff', 'webp'], path: mdiImageOutline, color: '#8e44ad' },
  { exts: ['zip', '7z', 'rar', 'gz', 'tar', 'bz2', 'xz'], path: mdiFolderZipOutline, color: '#a0522d' },
  { exts: ['js', 'ts', 'json', 'yaml', 'yml', 'toml', 'sh', 'sql', 'html', 'css', 'jl', 'c', 'cpp', 'java'], path: mdiCodeBraces, color: '#455a64' },
]

/** The file manager's icon for an entry, from its extension; never from its content. */
export function fileIcon(file: { type?: string; ext?: string }): string {
  if (file.type === 'folder') return svg(mdiFolder, '#f2b33d')
  if (file.type === 'multiple') return svg(mdiFileMultipleOutline, '#5c6370')
  if (file.type === 'search') return svg(mdiMagnify, '#5c6370')
  if (file.type === 'none') return svg(mdiFileOutline, '#9aa0a6')
  const ext = (file.ext ?? '').toLowerCase()
  const kind = KINDS.find((k) => k.exts.includes(ext))
  return kind ? svg(kind.path, kind.color) : svg(mdiFileOutline, '#5c6370')
}
