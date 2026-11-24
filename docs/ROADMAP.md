# serverScripts.FRONT: roteiro de desenvolvimento

Cada item é um PR para `develop`. Até a API existir, tudo roda contra `src/test/fakeApi.ts` e o
modo isolado; a ordem acompanha o roteiro da serverScripts.API.

---

## Fase 0: esqueleto

| PR | Entrega | Aceite |
|---|---|---|
| 0.1 | Vite + React + TS + MUI 9 + ESLint + Vitest, mesmas versões do trem.FRONT; modo isolado na 3014 com o tema do trem | `npm run build` e `npm run test:run` verdes |
| 0.2 | Module Federation (remoto `scripts`, `./App`, `./manifest`, `shared` singleton) | `remoteEntry.js` gerado; montado num host de teste |
| 0.3 | `ShellContext`, `FakeShell`, `services/api.ts` (token do shell, problem+json), `i18n/messages.ts` | testes de 401 e de erro traduzido |
| 0.4 | CI (lint, typecheck, testes, build), Dockerfile nginx, deploy em `main` | PR de teste verde; imagem sobe local |

## Fase 1: Arquivos

| PR | Entrega | Aceite |
|---|---|---|
| 1.1 | tabela, caminho, seletor de projeto, quadro do projeto, estados | sem ação de abrir/baixar (teste de regra) |
| 1.2 | nova pasta, renomear, mover, apagar com confirmação na linha | erros `project_in_use` e `invalid_path` |
| 1.3 | envio com tus: vários arquivos, pausar, retomar após fechar a aba, cota | queda simulada retoma |
| 1.4 | tranca e retenção (faixas), encerrar projeto | confirmação forte |

## Fase 2: shell

| PR | Onde | Entrega | Aceite |
|---|---|---|---|
| 2.1 | **trem.FRONT** | host Module Federation, registro de remotos, `ShellContext`, menu e Ctrl K pelo manifesto, *error boundary* (docs/SHELL.md) | produtos atuais iguais; remoto falso aparece no menu |
| 2.2 | este | ajustes que aparecerem na integração | Arquivos funcionando dentro do trem.FRONT local |

## Fase 3: Sessões

| PR | Entrega | Aceite |
|---|---|---|
| 3.1 | eventos ao vivo (`services/events.ts`, `useEvents`, reconexão, fallback) | reconexão sem perder eventos no fake |
| 3.2 | Sessões: cartões por estado, voltar ao IDE, encerrar, histórico | todos os estados com teste |
| 3.3 | Nova sessão "assim que possível": tamanho, duração, IDE, pacotes, previsão | erros de limite traduzidos |
| 3.4 | horário marcado: períodos livres, calendário e lista no celular | `slot_taken` recarrega |
| 3.5 | mais tempo, tamanho menor na fila, inatividade, faixa de reserva | contagem regressiva correta |

## Fase 4: Admin

| PR | Entrega |
|---|---|
| 4.1 | Servidor e Fila completa |
| 4.2 | Prioridades e limites |
| 4.3 | Projetos e retenção |
| 4.4 | Software e internet |
| 4.5 | Reservas e Serviços externos |
| 4.6 | IA em lotes e Auditoria |

Aceite comum: teste de regra que nenhuma tela de admin mostra campo de arquivo.

## Fase 5: acabamento

- Revisão de acessibilidade (teclado, leitores de tela, contraste nos dois temas).
- Teste de uso com uma pessoa sem conhecimento de servidor: envia uma base, pede uma sessão, roda
  um script e encerra, sem ajuda.

---

## Primeiros passos amanhã

1. Criar o repositório `serverScripts.FRONT` no GitHub (privado) e subir a branch de documentação.
2. Criar `main` e `develop` e abrir o PR de documentação.
3. Começar o PR 0.1.
