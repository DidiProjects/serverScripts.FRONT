# serverScripts.FRONT: contrato com o shell (trem.FRONT)

O trem.FRONT passa a ser **shell** de micro-frontends. Este documento define o que o shell entrega
ao remoto `scripts`, o que o remoto entrega ao shell e as mudanças necessárias no trem.FRONT.

---

## 1. O que o shell entrega (`ShellContext`)

```ts
export interface ShellContext {
  /** Versão deste contrato. O remoto recusa versões que não conhece. */
  contract: 1

  /** Token de acesso do authentik, renovado pelo shell quando preciso.
   *  Passa pelo refresh() único do shell: renovação nunca em paralelo. */
  getAccessToken(): Promise<string | null>

  /** Pessoa logada, a partir das claims do token. */
  user: {
    username: string
    displayName: string
    email?: string
    groups: readonly string[]   // inclui exec-proj-* e serverscripts:admin
    mfa: boolean                // amr contém "mfa"
  }

  /** Base de rota onde o remoto foi montado, ex.: "/scripts". */
  basePath: string

  /** Navegação do shell, para links que saem do produto. */
  navigate(to: string): void

  /** Avisos rápidos (o shell usa notistack). */
  notify(message: string, variant?: 'success' | 'info' | 'warning' | 'error'): void

  /** URL base da serverScripts.API. */
  apiBaseUrl: string
}
```

O shell renderiza:

```tsx
<ScriptsApp shell={shellContext} />
```

dentro do seu layout (barra lateral, cabeçalho, tema), na rota `/scripts/*`.

---

## 2. O que o remoto entrega (`manifest`)

```ts
export const manifest = {
  contract: 1,
  id: 'scripts',
  label: 'Servidor',
  basePath: '/scripts',
  /** Quem vê o produto: membro de pelo menos um projeto, ou admin. */
  visibleWhen: (groups: readonly string[]) =>
    groups.some((g) => g.startsWith('exec-proj-')) || groups.includes('serverscripts:admin'),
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
  adminWhen: (groups: readonly string[], mfa: boolean) =>
    groups.includes('serverscripts:admin') && mfa,
  commands: [
    { label: 'Nova sessão de IDE', path: 'sessoes/nova', keywords: 'rstudio jupyter vscode ide' },
    { label: 'Enviar arquivos', path: 'arquivos', keywords: 'upload base dados' },
  ],
  /** Páginas que ocupam a área de conteúdo inteira, sem a largura máxima e a margem do shell
   * (opcional no contrato 1; um shell que não conhece o campo só o ignora). */
  fullBleed: ['arquivos'],
}
```

Ícones vêm por nome (o shell resolve para `@mui/icons-material`), para o manifesto ser leve e
carregar antes do `App`.

---

## 3. Mudanças no trem.FRONT

1. **Host Module Federation:** `@module-federation/vite` no `vite.config.ts`, com `remotes`
   lidos de variável de build (`VITE_REMOTE_SCRIPTS`) e as mesmas dependências `shared` como
   `singleton`.
2. **Registro de remotos:** `src/remotes/registry.ts` lista os remotos conhecidos. Para cada um, o
   shell:
   - carrega o `manifest` e decide visibilidade com os grupos do token;
   - adiciona itens à barra lateral e ao Ctrl K;
   - cria a rota `<basePath>/*` com `lazy()` carregando o `App`;
   - envolve o `App` num *error boundary* com "Scripts está indisponível agora".
3. **`ShellContext`:** montado a partir de `session.ts` (`refresh()` único) e do `AuthProvider`.
   O token nunca é passado como valor fixo, sempre pela função.
4. **CSP e CORS:** `script-src` e `connect-src` passam a incluir a origem do remoto e a da
   serverScripts.API; a serverScripts.API inclui a origem do shell em `CORS_ORIGINS`.
5. **Testes:** um remoto falso em `src/test/` para testar menu, rota, erro de carga e versão de
   contrato desconhecida.
6. **Os produtos atuais não mudam.** O registro de produtos internos (`src/products/`) continua;
   remotos são uma segunda fonte de itens de menu.

Essas mudanças são um PR próprio no trem.FRONT (fase 2 do roteiro deste repositório).

---

## 4. Versionamento do contrato

- `contract` sobe só em mudança incompatível (ex.: troca de assinatura de `getAccessToken`).
- O shell aceita os contratos que conhece; o remoto confere `shell.contract` ao montar e mostra
  "Atualize a página" se for diferente.
- Campos novos opcionais não mudam o número.
