# serverScripts.FRONT: arquitetura

Proposta de arquitetura do portal. As decisões de produto estão no plano da plataforma
(`serverScripts.INFRA/docs/plano/ARQUITETURA.md`); o contrato da API, em `serverScripts.API/docs/API.md`.

---

## 1. Como o front é entregue

```
navegador
  │
  ├─► trem.FRONT (shell)  https://web.didilv93.com
  │      login authentik, layout, menu, Ctrl K, tema
  │      carrega ──► remoteEntry.js do serverScripts.FRONT
  │
  ├─► serverScripts.FRONT (remoto)  https://scripts-front.didilv93.com/remoteEntry.js
  │      só arquivos estáticos (JS, CSS); nenhum dado
  │
  ├─► serverScripts.API  https://exec.didilv93.com:8443/v1/...
  │      REST, SSE e tus, com o token do authentik (CORS para a origem do shell)
  │
  └─► IDE da sessão  https://exec.didilv93.com:8443/user/<pessoa>/<projeto>/  (aba própria)
```

- O remoto é **estático e sem dados**: pode ser servido fora da zona sigilosa, como o trem.FRONT
  (container nginx pelo túnel da Cloudflare). Os domínios acima são exemplos; os definitivos saem da
  fase 0 da plataforma.
- Os dados só trafegam entre o navegador e a API, dentro da VM, pelo Resource TCP do Pangolin.
- O IDE não é parte deste front: o botão "Voltar ao IDE" abre o `open_url` que a API devolve.

---

## 2. Module Federation

Plugin `@module-federation/vite`, como **remoto** de nome `scripts`.

```ts
// vite.config.ts (esboço)
federation({
  name: 'scripts',
  filename: 'remoteEntry.js',
  exposes: {
    './App': './src/remote/App.tsx',          // componente raiz montado em /scripts/*
    './manifest': './src/remote/manifest.ts', // itens de menu, Ctrl K, permissões
  },
  shared: {
    react: { singleton: true, requiredVersion: '^19.3.0' },
    'react-dom': { singleton: true, requiredVersion: '^19.3.0' },
    'react-router': { singleton: true, requiredVersion: '^7.18.0' },
    '@mui/material': { singleton: true, requiredVersion: '^9.5.0' },
    '@emotion/react': { singleton: true },
    '@emotion/styled': { singleton: true },
  },
})
```

- **`./App`** recebe do shell o `ShellContext` (docs/SHELL.md) e renderiza as rotas do produto
  com `<Routes>` relativas. O shell monta em `/scripts/*`.
- **`./manifest`** descreve o que o shell mostra fora do remoto: itens do menu, entradas do Ctrl K
  e a permissão que libera o produto. O shell lê o manifesto antes de carregar o `App`, para o menu
  aparecer mesmo com o remoto ainda baixando.
- **Tema:** o remoto não cria `ThemeProvider`; usa o do shell (MUI é singleton). Isso garante
  claro/escuro e as mesmas cores sem duplicar o tema.
- **Falha do remoto:** se o `remoteEntry.js` não carregar, o shell mostra "Scripts está
  indisponível agora" e o resto do trem.FRONT segue funcionando.

---

## 3. Estrutura

```
src/
├── remote/
│   ├── App.tsx               # raiz exposta: providers do produto + rotas
│   ├── manifest.ts           # menu, Ctrl K, permissão
│   └── shell.ts              # tipo ShellContext e o hook useShell()
├── standalone/
│   ├── main.tsx              # modo isolado: shell falso, tema do trem copiado, API falsa ou real
│   └── FakeShell.tsx
├── routes.tsx                # rotas relativas (arquivos, sessoes, sessoes/nova, admin/*)
├── pages/
│   ├── files/                # Arquivos
│   ├── sessions/             # Sessões, Nova sessão
│   └── admin/                # Servidor, Fila, Prioridades e limites, Reservas, Serviços,
│                             # IA em lotes, Projetos e retenção, Software e internet, Auditoria
├── components/               # peças do produto (SessionCard, PeriodPicker, FileTable, UploadList,
│                             # ResourceChooser, StateChip, ClassChip, Timeline, Calendar...)
├── services/
│   ├── api.ts                # cliente HTTP: base URL, token do shell, problem+json → ApiError
│   ├── projects.ts, files.ts, sessions.ts, packages.ts, admin.ts
│   ├── uploads.ts            # tus-js-client
│   └── events.ts             # stream SSE com fetch, reconexão e Last-Event-ID
├── state/
│   └── eventsStore.ts        # assinatura dos eventos por tela
├── hooks/
│   ├── useLoad.ts            # mesmo padrão do trem.FRONT
│   ├── useEvents.ts          # assina tipos de evento e atualiza a tela
│   └── useNow.ts             # relógio para contagens regressivas
├── i18n/
│   └── messages.ts           # textos e tradução dos códigos de erro e motivos
└── test/
    ├── fakeApi.ts            # API simulada (rotas e eventos)
    ├── fakeShell.tsx
    └── setup.ts
```

Regras:
- Página não chama `fetch`: usa `services/*` e `useLoad`.
- Textos vivem em `i18n/messages.ts`, com os **códigos** da API como chave
  (`project_locked`, `slot_taken`, motivos `resources`, `reservation`...). Nenhum texto de erro vem
  pronto da API para a tela.
- Componentes de admin não importam `services/files.ts` (verificado por regra de lint de
  importação), espelhando a separação da API.

---

## 4. Dados e eventos ao vivo

- **Leitura:** `useLoad(() => sessions.list())`, como no trem.FRONT.
- **Ao vivo:** `services/events.ts` abre **um** stream `GET /v1/events` por aba, com
  `fetch` + `ReadableStream` e o token no `Authorization` (biblioteca
  `@microsoft/fetch-event-source` ou implementação própria pequena). Reconecta com backoff e
  `Last-Event-ID`. Antes de cada reconexão, pede um token novo ao shell.
- `useEvents(['session.queued', 'session.ready'], handler)` assina tipos de evento; as telas
  atualizam o item afetado sem recarregar a lista inteira.
- **Fallback:** se o stream cair por mais de 30 s, as telas de sessão recarregam a cada 15 s até
  ele voltar.
- **Admin:** Servidor, Fila, Reservas e Histórico recarregam a cada `admin.queue_changed`
  (`useLive(ADMIN_LIVE, reload)`, com o mesmo fallback).
- **Contagens regressivas** ("termina em 1 h 58 min") são calculadas no front a partir de
  `ends_at`, com `useNow` atualizando a cada 30 s; a API não manda evento por minuto.

---

## 5. Envio de arquivos

- `tus-js-client` contra `/v1/projects/{slug}/uploads`, partes de 16 MB, com o token do shell em
  cada requisição (`onBeforeRequest`).
- A retomada depois de fechar a aba usa o armazenamento de URLs do próprio tus (`localStorage`),
  com chave por arquivo (nome, tamanho, data de modificação) e projeto. Só a URL do envio fica no
  navegador, nunca conteúdo.
- Vários arquivos em paralelo (até 3), com pausar, continuar e cancelar.
- Antes de começar: confere o espaço livre do projeto e recusa com mensagem clara se não couber.
- O `upload.completed` do SSE coloca o arquivo na tabela; a lista não é recarregada inteira.

---

## 6. Erros e estados

- `services/api.ts` converte `application/problem+json` em `ApiError { code, status, details }`.
- Cada tela trata os códigos que fazem sentido nela (ex.: Nova sessão trata `slot_taken` recarregando
  os períodos livres e avisando "Esse horário acabou de ser ocupado. Escolha outro.").
- Estados obrigatórios em toda lista: carregando (esqueleto), vazio (com a próxima ação),
  erro (com "Tentar de novo") e sem permissão.
- `401`: pede ao shell um token novo uma vez; se falhar, o shell cuida do login.

---

## 7. Acessibilidade e responsividade

- Mesmo padrão do trem.FRONT: foco visível, navegação por teclado em tabelas e escolhas,
  `aria-live` nas mudanças de estado da sessão e no progresso de envio.
- Cores semânticas (ok, aviso, erro) sempre com texto junto; nada só por cor.
- Funciona em celular: a tabela de arquivos vira lista; o calendário de períodos vira lista por
  dia.

---

## 8. Testes

- Vitest + Testing Library, renderizando com StrictMode, como no trem.FRONT.
- `fakeApi.ts` responde as rotas e emite eventos SSE controlados pelo teste
  (`emit('session.ready', {...})`).
- `fakeShell.tsx` entrega token, usuário (comum ou admin) e navegação.
- Testes obrigatórios por tela: estados (carregando, vazio, erro), fluxo principal, cada código de
  erro tratado.
- Testes de regra: nenhuma tela de Arquivos tem ação de abrir ou baixar; nenhuma tela de admin
  mostra campo de arquivo.
- **Contrato com o shell:** um teste monta o `App` exposto com o `FakeShell` e confere que ele não
  cria `ThemeProvider` próprio e respeita a base de rota.

---

## 9. Build, CI e deploy

- **CI** (GitHub Actions, PR para `develop` e `main`): `npm ci`, lint, typecheck, testes, build.
- **Imagem:** `nginxinc/nginx-unprivileged`, como a do trem.FRONT, servindo `dist/`:
  - `remoteEntry.js` com `Cache-Control: no-cache` (o shell sempre pega a versão nova);
  - `assets/*` com cache longo (nomes com hash);
  - CORS liberado só para a origem do shell;
  - `/healthz`.
- **Deploy** (em `main`): push para `ghcr.io/didiprojects/serverscripts.front`, deploy por SSH no
  servidor, container somente leitura atrás do túnel da Cloudflare, como o `trem-front`.
- **Compatibilidade:** o `manifest` exposto tem `version`; o shell ignora um remoto com versão de
  contrato que não conhece e mostra o aviso de indisponível.
