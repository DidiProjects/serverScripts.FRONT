# serverScripts.FRONT

React + Vite + MUI 9, publicado como **remoto Module Federation** carregado pelo trem.FRONT (shell).
Fala só com a serverScripts.API. Dev server isolado na 3014.

Regras gerais (autonomia, commits, testes, comentários) vivem em `~/.claude/`. Aqui só o que é
regra **deste** repositório.

## Regras que não se negociam

- **Nunca mostrar nem baixar conteúdo de arquivo.** Não existe pré-visualização, "abrir" ou
  "baixar" na tela de Arquivos. Para ver conteúdo, a pessoa abre uma sessão de IDE.
- **Telas de admin não pedem nem mostram nomes de arquivo.** A API nem devolve; o front também não
  monta nada parecido.
- **Sem login próprio.** Token, usuário e permissões chegam do shell pelo `ShellContext`
  (`docs/SHELL.md`). O remoto nunca guarda token.
- **Token fora da URL.** Eventos ao vivo usam `fetch` com `Authorization`, não `EventSource`.
- **Dependências compartilhadas com o shell** (`react`, `react-dom`, `react-router`,
  `@mui/material`, `@emotion/*`) ficam como `singleton` no Module Federation e na mesma faixa de
  versão do trem.FRONT. Subir uma delas aqui exige subir lá.

## Herdado do trem.FRONT (mesmas armadilhas)

- MUI 9 não aceita system props: `alignItems`, `textAlign` etc. vão no `sx`.
- `borderRadius` numérico no `sx` multiplica 16: usar string em px.
- O React Compiler recusa setState síncrono em effect: dados da API passam por `useLoad`, que só
  faz setState no `.then`.
- `npm install` no Windows apaga `@emnapi/*` do lockfile: partir do lockfile anterior e acrescentar
  só a dependência nova.

## Testes

`npm run test:run` (Vitest + Testing Library). A API é simulada por `src/test/fakeApi.ts`, e o
shell por `src/test/fakeShell.tsx`.
