/** What the shell shows before loading the App: menu, Ctrl K and who sees the product
 * (docs/SHELL.md, section 2). Plain data and two functions, so it loads before the App. */

const PROJECT_GROUP = 'exec-proj-'
const ADMIN_GROUP = 'serverscripts:admin'

export const manifest = {
  contract: 1,
  id: 'scripts',
  label: 'Servidor',
  basePath: '/scripts',
  visibleWhen: (groups: readonly string[]) =>
    groups.some((g) => g.startsWith(PROJECT_GROUP)) || groups.includes(ADMIN_GROUP),
  menu: [
    { label: 'Arquivos', path: 'arquivos', icon: 'folder' },
    { label: 'Sessões', path: 'sessoes', icon: 'code', badge: 'activeSessions' },
  ],
  adminMenu: [
    { label: 'Servidor', path: 'admin/servidor' },
    { label: 'Fila completa', path: 'admin/fila' },
    { label: 'Prioridades e limites', path: 'admin/limites' },
    { label: 'Reservas', path: 'admin/reservas' },
    { label: 'Serviços externos', path: 'admin/servicos' },
    { label: 'Histórico', path: 'admin/historico' },
    { label: 'Projetos e retenção', path: 'admin/projetos' },
    { label: 'Software e internet', path: 'admin/software' },
    { label: 'Auditoria', path: 'admin/auditoria' },
  ],
  // The API refuses admin routes without a second factor: the shell hides them too.
  adminWhen: (groups: readonly string[], mfa: boolean) => groups.includes(ADMIN_GROUP) && mfa,
  commands: [
    { label: 'Nova sessão de JupyterLab', path: 'sessoes/nova?ide=jupyter', keywords: 'jupyter python notebook ide' },
    { label: 'Nova sessão de RStudio', path: 'sessoes/nova?ide=rstudio', keywords: 'rstudio r ide' },
    { label: 'Nova sessão de VS Code', path: 'sessoes/nova?ide=vscode', keywords: 'vscode code ide' },
    { label: 'Nova sessão de Terminal', path: 'sessoes/nova?ide=terminal', keywords: 'terminal bash shell linha de comando' },
    { label: 'Enviar arquivos', path: 'arquivos', keywords: 'upload base dados' },
  ],
  // The explorer takes the whole content area, like Drive (trem.FRONT: RemoteManifest.fullBleed).
  fullBleed: ['arquivos'],
} as const

export default manifest
