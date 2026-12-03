import ArticleOutlined from '@mui/icons-material/ArticleOutlined'
import Code from '@mui/icons-material/Code'
import DataObject from '@mui/icons-material/DataObject'
import Folder from '@mui/icons-material/Folder'
import FolderZipOutlined from '@mui/icons-material/FolderZipOutlined'
import ImageOutlined from '@mui/icons-material/ImageOutlined'
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined'
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined'
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined'
import TableChartOutlined from '@mui/icons-material/TableChartOutlined'
import TerminalOutlined from '@mui/icons-material/TerminalOutlined'
import type { SvgIconProps } from '@mui/material/SvgIcon'
import type { ComponentType } from 'react'

export interface Kind {
  label: string
  Icon: ComponentType<SvgIconProps>
  color: string
}

const FOLDER: Kind = { label: 'Pasta', Icon: Folder, color: '#8f9aa8' }
const OTHER: Kind = { label: 'Arquivo', Icon: InsertDriveFileOutlined, color: '#8f9aa8' }

// By extension only: the portal never reads a file's content.
const KINDS: [string[], Kind][] = [
  [['py'], { label: 'Python', Icon: Code, color: '#4b8bbe' }],
  [['r', 'rmd', 'qmd'], { label: 'R', Icon: Code, color: '#2c7fd6' }],
  [['rds', 'rdata', 'pkl', 'parquet', 'feather', 'h5', 'sqlite', 'db'], { label: 'Dados', Icon: DataObject, color: '#7b61ff' }],
  [['ipynb'], { label: 'Notebook', Icon: MenuBookOutlined, color: '#f37726' }],
  [['csv', 'tsv', 'xls', 'xlsx', 'ods'], { label: 'Planilha', Icon: TableChartOutlined, color: '#1e9e5a' }],
  [['json', 'yaml', 'yml', 'toml', 'xml'], { label: 'Configuração', Icon: DataObject, color: '#c08b30' }],
  [['md', 'txt', 'log', 'doc', 'docx', 'odt', 'rtf'], { label: 'Documento', Icon: ArticleOutlined, color: '#4285f4' }],
  [['pdf'], { label: 'PDF', Icon: PictureAsPdfOutlined, color: '#ea4335' }],
  [['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'tif', 'tiff', 'bmp'], { label: 'Imagem', Icon: ImageOutlined, color: '#d93fa4' }],
  [['zip', '7z', 'rar', 'gz', 'tgz', 'tar', 'bz2', 'xz'], { label: 'Compactado', Icon: FolderZipOutlined, color: '#a0703c' }],
  [['sh', 'bash', 'ps1', 'bat'], { label: 'Script', Icon: TerminalOutlined, color: '#5f6b7a' }],
  [['js', 'ts', 'tsx', 'jsx', 'sql', 'html', 'css', 'jl', 'c', 'cpp', 'h', 'java', 'go', 'rs'], { label: 'Código', Icon: Code, color: '#5f6b7a' }],
]

export function kindOf(entry: { name: string; type: 'file' | 'dir' }): Kind {
  if (entry.type === 'dir') return FOLDER
  const dot = entry.name.lastIndexOf('.')
  if (dot <= 0) return OTHER
  const ext = entry.name.slice(dot + 1).toLowerCase()
  return KINDS.find(([exts]) => exts.includes(ext))?.[1] ?? OTHER
}
