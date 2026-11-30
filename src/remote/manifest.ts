/** What the shell shows before loading the App: menu, Ctrl K and who sees the product
 * (docs/SHELL.md, section 2). Plain data and two functions, so it loads before the App. */

const PROJECT_GROUP = 'exec-proj-'
const ADMIN_GROUP = 'serverscripts:admin'

export const manifest = {
  contract: 1,
  id: 'scripts',
  label: 'Scripts',
  basePath: '/scripts',
  visibleWhen: (groups: readonly string[]) =>
    groups.some((g) => g.startsWith(PROJECT_GROUP)) || groups.includes(ADMIN_GROUP),
  menu: [
    { label: 'Arquivos', path: 'arquivos', icon: 'folder' },
    { label: 'Sessões de IDE', path: 'sessoes', icon: 'code', badge: 'activeSessions' },
  ],
  adminMenu: [
    { label: 'Servidor', path: 'admin/servidor' },
    { label: 'Fila completa', path: 'admin/fila' },
    { label: 'Prioridades e limites', path: 'admin/limites' },
    { label: 'Reservas', path: 'admin/reservas' },
    { label: 'Serviços externos', path: 'admin/servicos' },
    { label: 'IA em lotes', path: 'admin/ia' },
    { label: 'Projetos e retenção', path: 'admin/projetos' },
    { label: 'Software e internet', path: 'admin/software' },
    { label: 'Auditoria', path: 'admin/auditoria' },
  ],
  // The API refuses admin routes without a second factor: the shell hides them too.
  adminWhen: (groups: readonly string[], mfa: boolean) => groups.includes(ADMIN_GROUP) && mfa,
  commands: [
    { label: 'Nova sessão de IDE', path: 'sessoes/nova', keywords: 'rstudio jupyter vscode ide' },
    { label: 'Enviar arquivos', path: 'arquivos', keywords: 'upload base dados' },
  ],
} as const

export default manifest
