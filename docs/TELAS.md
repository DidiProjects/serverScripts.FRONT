# serverScripts.FRONT: telas

Especificação de cada tela. A referência visual é o protótipo navegável
(`serverScripts.INFRA/docs/plano/prototipo/index.html`); aqui ficam as regras, os estados e os textos.
Rotas da API: `serverScripts.API/docs/API.md`.

Convenções de texto: português, voz ativa, botão diz o que acontece ("Pedir sessão", não
"Enviar"); erro diz o que houve e o que fazer.

---

## Pessoa

### 1. Arquivos — `/scripts/arquivos`

**Para quê:** organizar a pasta do projeto sem fila.

A pasta é o **SVAR React File Manager** (`@svar-ui/react-filemanager`, MIT, tema Material com as
cores do portal; INFRA `docs/plano/UX-SERVIDOR.md`), ligado à API por `src/pages/files/fileManager.ts`.

| Elemento | Comportamento |
|---|---|
| Seletor de projeto | projetos da pessoa (`GET /v1/me`); lembra o último escolhido |
| Barra lateral | "Novo" (Nova pasta, Enviar arquivos), árvore de pastas (carregadas ao abrir) e o espaço usado da cota |
| Barra de cima | migalhas, busca, painel de detalhes, modos cartões / tabela / dois painéis |
| Seleção | múltipla (Ctrl/Shift); Recortar + Colar move, Renomear, Apagar (com confirmação) em lote |
| Enviar | menu, botão ou arrastar para a pasta: vai pelo tus (`useUploads`), não pela árvore; a lista de envios fica acima, com Pausar/Continuar/Cancelar |
| Ícones | pelo tipo (extensão), desenhados com `@mdi/js`; nada é carregado de CDN |
| Sessão | "Voltar ao <IDE>" quando a pessoa tem sessão pronta no projeto; senão "Abrir num IDE" |
| Aviso de retenção | a 7 dias ou menos: "Este projeto será apagado em N dias por falta de uso. Abrir uma sessão nele renova o prazo." |
| Projeto em uso | faixa "Bruno está com uma sessão neste projeto até 16h…"; os menus perdem mover, renomear e apagar; enviar e criar pasta continuam |
| Encerrar projeto | no fim da página, discreto; confirmação digitando o nome do projeto |
| Celular | abaixo de 768 px o SVAR esconde a árvore atrás de um botão |

**Estados:** pasta vazia ("Pasta vazia"), sem projetos ("Você ainda não participa de nenhum projeto. Peça ao admin para incluir você em um.").

**Erros tratados:** `project_in_use`, `quota_exceeded` ("Não cabe: faltam 2,1 GB no projeto."),
`invalid_path` ("Nomes não podem ter / nem começar com ponto.").

**Eventos:** `upload.completed`, `project.locked`, `project.unlocked`, `project.closed`.

**Não existe aqui:** abrir, pré-visualizar, copiar ou baixar arquivo, nem criar arquivo vazio: os
menus não oferecem e o adaptador recusa as ações. Texto fixo: "Para ver o
conteúdo de um arquivo, abra o projeto numa sessão de IDE."

---

### 2. Nova sessão — `/scripts/sessoes/nova`

**Para quê:** pedir um computador com IDE.

Formulário em uma coluna, resumo fixo ao lado:

| Campo | Regras |
|---|---|
| Projeto | projetos da pessoa; se trancado no período, mostra quem e até quando |
| IDE | RStudio, JupyterLab, VS Code (cartões com o que cada um oferece) |
| Núcleos | opções dentro do limite (`GET /v1/me`); acima do limite, desabilitadas com dica. Cada opção mostra a memória que traz: "4 núcleos · 9,6 GB" (`limits.memory_mb_per_cpu`). Não há campo de memória (plano, decisão 12.22); dica: "Precisa de mais memória? Escolha mais núcleos." |
| Duração | idem; texto: "A sessão fica ligada o tempo todo, mesmo com o navegador fechado. No fim do tempo ela é encerrada: o que estiver salvo na pasta fica." |
| Pacotes | lista do projeto para o runtime do IDE, editável (adicionar, remover, versão opcional); "Restaurar padrão" |
| Quando | **Assim que possível** ou **Em um horário marcado** |
| Horário marcado | calendário dos próximos dias só com os **períodos livres** (`/v1/sessions/availability`), em blocos de 30 min; no celular, lista por dia |

**Internet:** não é campo; vem do projeto (plano, decisão 12.24). No resumo, uma linha fixa:
"Pacotes: sempre disponíveis" e, conforme o projeto, "Sem internet" ou "Com internet: a sessão
pode enviar dados do projeto para fora; cada conexão fica registrada." Enviar arquivos para o
projeto funciona nos dois casos.

**Resumo:** projeto, IDE, tamanho, duração, internet e:
- assim que possível: "Previsão: começa por volta de 14h, termina às 18h" e o motivo, se houver
  espera ("o servidor está reservado até 14h"); se um tamanho menor começar antes, sugere;
- marcado: "Garantido: amanhã das 8h às 12h";
- horas agendadas na semana: "6 de 40 h usadas".

**Botão:** "Pedir sessão" ou "Agendar sessão".

**Erros tratados:** `slot_taken` (recarrega os períodos: "Esse horário acabou de ser ocupado.
Escolha outro."), `project_locked`, `limit_exceeded`, `weekly_hours_exceeded`,
`too_many_sessions` ("Você já tem 2 sessões. Encerre uma para pedir outra.").

**Depois de pedir:** vai para Sessões, com o cartão novo em destaque e o aviso "Avisamos por e-mail
quando estiver pronta."

---

### 3. Sessões — `/scripts/sessoes`

**Para quê:** acompanhar e voltar às sessões.

Faixa no topo quando houver reserva em vigor: "O servidor está reservado para um serviço externo
até 14h (16 de 24 CPUs)."

**Cartão por estado:**

| Estado | Mostra | Ações |
|---|---|---|
| `preparing` | "Preparando pacotes: 12 de 23" com barra | Cancelar |
| `queued` | posição, previsão, motivo traduzido; sugestão de tamanho menor | Pedir tamanho menor, Desistir |
| `scheduled` | "Começa amanhã às 8h, garantido" | Cancelar |
| `starting` | progresso real do JupyterHub ("iniciando o RStudio") | — |
| `ready` | tempo restante (barra), tamanho, "Continua ligada com a aba fechada" | **Voltar ao RStudio** (abre `open_url` em aba nova), Pedir mais 1 h, Encerrar |
| `ready` ociosa | "Sem uso há 22 min. Será encerrada às 15h40 se continuar assim." | Voltar ao IDE |
| falha de pacotes | "3 pacotes não foram instalados: sf, terra, rgdal." com o log | Ver log |

Confirmação de "Encerrar" na própria tela: "Encerrar agora? O que não foi salvo se perde."

**Histórico:** projeto, IDE, tamanho pedido, quando, duração, uso máximo, e o selo "Pediu mais que
o necessário" quando `oversized`.

**Eventos:** todos os `session.*`, `project.locked`/`unlocked`, `reservation.*`.

**Motivos traduzidos** (`queue.reason`):

| Código | Texto |
|---|---|
| `resources` | aguardando espaço no servidor |
| `reservation` | o servidor está reservado até HH:MM |
| `priority` | há pedidos com prioridade na frente |
| `limit` | você já está usando o máximo permitido ao mesmo tempo |
| `paused` | novas sessões estão pausadas para manutenção |

---

## Admin

Todas exigem `serverscripts:admin` com MFA. Nenhuma mostra nome nem conteúdo de arquivo.

### 4. Servidor — `/scripts/admin/servidor`
Ocupação de CPUs e memória por classe (barras empilhadas com legenda em texto), sessões abertas, na
fila e agendadas hoje, disco total dos projetos, saúde dos serviços, linha do tempo do dia
(reservas, janela da IA, sessões agendadas, agora). Ação **Pausar novas sessões / Liberar**, com
faixa explicando o efeito.

### 5. Fila completa — `/scripts/admin/fila`
Tabela: o quê (IDE, lote, reserva), projeto ou serviço, pessoa, classe, estado, detalhe, recursos.
Filtro por classe. Ações: mudar classe, +1 h, encerrar (confirmação na linha, com o motivo
registrado). Atualiza ao vivo (`admin.queue_changed`).

### 6. Prioridades e limites — `/scripts/admin/limites`
Classes com quanto cada uma pode ocupar; limites de sessão (núcleos, duração, simultâneas,
horas semanais, antecedência); inatividade (aviso e fim); folga sempre livre; janela da IA
(liga/desliga, horário); projetos com classe alta e data de volta.

### 7. Reservas — `/scripts/admin/reservas`
Calendário da semana com reservas de serviços, janela da IA e sessões agendadas (sem nomes de
pessoas, só "sessão agendada"). Nova reserva com validações exibidas antes de confirmar (cota,
folga, sessões que seriam afetadas).

### 8. Serviços externos — `/scripts/admin/servicos`
Serviços vinculados (a conta nasce no authentik), classe, cotas, uso na semana, avisos
automáticos; editar e suspender.

### 9. IA em lotes — `/scripts/admin/ia`
Modelo, lotes do dia, itens processados, tempo de IA, interrupções e tempo perdido recarregando o
modelo; cancelar lote.

### 10. Projetos e retenção — `/scripts/admin/projetos`
Projetos com tipo, membros (quantidade), espaço, cota (editável), último uso, dias até o
encerramento, classe, internet. Ações: estender 30 dias, mudar cota, ligar ou desligar a internet
do projeto (confirmação que diz que, com internet, qualquer membro pode enviar dados do projeto
para fora; vale a partir da próxima sessão; auditado), encerrar (mesma confirmação forte da
pessoa).

### 11. Software e internet — `/scripts/admin/software`
Versões das imagens de cada IDE; listas padrão de pacotes por IDE (editáveis); projetos com
internet liberada (atalho para a tela 10); limites do Git (tamanho de push, extensões recusadas).
Pacotes vêm sempre dos espelhos internos (plano, decisão 12.24).

### 12. Auditoria — `/scripts/admin/auditoria`
Tabela filtrável: quando, quem, ação, projeto ou serviço, detalhe. Eventos de arquivo aparecem
como contagem, tamanho e hash ("1 arquivo · 128 MB · sha256 9f2c…"); pushes como repositório,
commits, quantidade de arquivos e bytes. Aba "Saída": bloqueios e alertas de volume por sessão.
Exportar CSV.
