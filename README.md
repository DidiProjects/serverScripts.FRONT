# serverScripts.FRONT

Portal da plataforma **serverScripts v3**, entregue como **micro-frontend** dentro do trem.FRONT.
São duas interfaces para quem escreve scripts mas não opera servidores:

1. **Arquivos**, sempre disponível e sem fila: ver a pasta do projeto, enviar, criar pastas,
   renomear, mover e apagar. O portal **nunca** mostra nem baixa o conteúdo de um arquivo.
2. **Sessões**, pedidas na fila: um cartão por IDE (JupyterLab, RStudio, VS Code; Terminal em breve),
   núcleos (a memória vem junto), duração em hh:mm, os pacotes e quando começar. Quando a sessão fica pronta, o IDE abre numa aba
   própria sobre a mesma pasta, e continua rodando com a aba fechada até o fim do tempo.

Mais as telas de **admin**, que gerenciam sessões e projetos sem ver nomes nem conteúdo de
arquivos.

> **Status:** proposta de arquitetura, sem código. O protótipo navegável das telas está no
> repositório serverScripts.INFRA, em `docs/plano/prototipo/index.html`.

## Onde este repositório se encaixa

| Repositório | Papel |
|---|---|
| trem.FRONT | o **shell**: login no authentik, layout, tema, menu, Ctrl K. Carrega este remoto |
| **serverScripts.FRONT** (este) | as telas do produto, publicadas como remoto Module Federation |
| serverScripts.API | a `scripts-api`, única API que este front chama |
| serverScripts.INFRA | a plataforma (Slurm, JupyterHub, IDEs). O plano geral está em `docs/plano/` |

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | pilha, Module Federation, estrutura, dados e eventos ao vivo, envio de arquivos, erros, acessibilidade, testes, build e deploy |
| [docs/SHELL.md](docs/SHELL.md) | contrato com o trem.FRONT e as mudanças que o shell precisa receber |
| [docs/TELAS.md](docs/TELAS.md) | cada tela: o que mostra, estados, textos, ações, rotas da API e eventos |
| [docs/ROADMAP.md](docs/ROADMAP.md) | ordem de desenvolvimento, PR por PR |

## Pilha prevista

React 19 · TypeScript · Vite · MUI 9 (mesmo tema do trem.FRONT) · react-router 7 ·
`@module-federation/vite` · `tus-js-client` · Vitest + Testing Library · ESLint.

A mesma base do trem.FRONT, para o remoto compartilhar React, MUI e o roteador com o shell em vez de
carregar cópias.

## Desenvolvimento (quando houver código)

```bash
npm ci
npm start            # modo isolado na 3014: shell falso + API falsa, sem authentik
npm run test:run
npm run build        # gera remoteEntry.js e os assets em dist/
```

Para testar dentro do trem.FRONT real: `npm run preview` (serve o `dist/` na 3014) e, no
trem.FRONT, `VITE_REMOTE_SCRIPTS=http://localhost:3014/remoteEntry.js npm start`.
