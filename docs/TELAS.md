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
| Barra lateral | "Novo" (Nova pasta, Enviar arquivos), árvore de pastas (carregadas ao abrir) e o espaço usado da cota, que acompanha ao vivo (`project.usage_changed`) o que uma sessão grava |
| Barra de cima | migalhas, busca, painel de detalhes, modos cartões / tabela / dois painéis |
| Seleção | múltipla (Ctrl/Shift); Recortar + Colar move, Renomear, Apagar (com confirmação) em lote |
| Teclado | Enter = duplo clique; Delete apaga (com confirmação); F2 renomeia; ↑/↓ e Home/End selecionam (Shift estende); Ctrl+A tudo; Esc limpa; Ctrl+X e, na pasta de destino, Ctrl+V movem; Backspace ou Alt+↑ sobe uma pasta |
| Enviar | menu, botão ou arrastar para a pasta: vai pelo tus (`useUploads`), não pela árvore; a lista de envios fica acima, com Pausar/Continuar/Cancelar |
| Ícones | pelo tipo (extensão), desenhados com `@mdi/js`; nada é carregado de CDN |
| Sessão | "Voltar ao <IDE>" quando a pessoa tem sessão pronta no projeto; senão "Abrir num IDE" |
| Aviso de retenção | a 7 dias ou menos: "Este projeto será apagado em N dias por falta de uso. Abrir uma sessão nele renova o prazo." |
| Projeto em uso | faixa "Bruno está com uma sessão neste projeto até 16h…"; os menus perdem mover, renomear e apagar; enviar e criar pasta continuam |
| Encerrar projeto | no fim da página, discreto; confirmação digitando o nome do projeto |
| Celular | abaixo de 768 px o SVAR esconde a árvore atrás de um botão |

**Estados:** pasta vazia ("Pasta vazia"), sem projetos ("Você ainda não tem projetos" e o botão
"Criar projeto"), projeto em preparo ("Preparando o projeto…", enquanto a pasta e o grupo chegam à
VM, até ~1 min; a lista tenta de novo a cada 5 s, sozinha).

**Projetos (decisão de 2026-12-03):** quem tem acesso ao Servidor cria projetos ("+" ao lado de
"Projetos" no painel lateral, ou o botão do estado vazio), até o limite que o admin define. O
botão "Compartilhar", ao lado de "Abrir num IDE", abre o diálogo do projeto: quem está nele,
convites pendentes (com "Cancelar convite"), convidar por e-mail ou por usuário num campo só (com
@ é e-mail: o link aparece uma vez, com "Copiar link", e vale 7 dias; sem @ é usuário: sem link,
vale 2 dias) e "Sair do projeto" (o último membro não sai: encerra). No topo de Arquivos ficam os
convites abertos para a pessoa (por usuário ou para o e-mail dela), com "Aceitar" e "Recusar"; o
vencido some. O convite chega por e-mail
como `/scripts/convite#<token>`: a página mostra quem convidou e para qual projeto, e "Aceitar e
entrar" leva aos arquivos dele. O token fica depois do `#`, nunca vai a um servidor, e some da
barra de endereço assim que a página o lê.

**Erros tratados:** `project_in_use`, `quota_exceeded` ("Não cabe: faltam 2,1 GB no projeto."),
`invalid_path` ("Nomes não podem ter / nem começar com ponto.").

**Eventos:** `upload.completed`, `project.locked`, `project.unlocked`, `project.closed`.

**Não existe aqui:** abrir, pré-visualizar, copiar ou baixar arquivo, nem criar arquivo vazio: os
menus não oferecem e o adaptador recusa as ações. Texto fixo: "Para ver o
conteúdo de um arquivo, abra o projeto numa sessão de IDE."

---

### 2. Nova sessão — `/scripts/sessoes/nova?ide=<id>`

**Para quê:** pedir um computador com IDE. Chega-se a ela pelo cartão do IDE em Sessões
(INFRA `docs/plano/UX-SERVIDOR.md`).

Formulário à esquerda, resumo ao lado (fixo no desktop; abaixo do formulário no celular):

| Campo | Regras |
|---|---|
| Projeto | projetos da pessoa |
| IDE | vem do cartão; dá para trocar |
| Núcleos | **autocomplete** dentro de `limits.cpus` (`GET /v1/me`), começando em `cpus_default`. Cada opção mostra a memória que traz ("4 núcleos · 9,6 GB"), lida do nó no Slurm; com a fila sem responder (`memory_mb_per_cpu` nulo) a memória some, nunca aparece como zero. Não há campo de memória (plano, decisão 12.22) |
| Duração | campo **hh:mm**, entre `limits.duration` (ISO 8601), em passos de 15 min; enviado como ISO 8601 (`PT3H30M`) |
| Quando | **Assim que possível** ou **Horário marcado** |
| Horário marcado | **calendário** (MUI X `DateCalendar`, pt-BR) dos próximos 14 dias, só com os dias que têm período livre (`/v1/sessions/availability`); a **hora digitada** hh:mm, conferida contra os períodos livres do dia, que aparecem como atalhos; enviado em RFC 3339 com o fuso do navegador |
| Pacotes | recolhido ("Pacotes instalados antes de abrir · N"): a lista do projeto para o runtime do IDE, editável; "Restaurar padrão" |

**Internet:** não é campo; vem do projeto (plano, decisão 12.24). No resumo, uma linha fixa:
"Pacotes: sempre disponíveis" e, conforme o projeto, "Sem internet" ou "Com internet: a sessão
pode enviar dados do projeto para fora; cada conexão fica registrada." Enviar arquivos para o
projeto funciona nos dois casos.

**Resumo:** projeto, IDE, tamanho, duração, internet e:
- assim que possível: "Previsão: começa por volta de 14h, termina às 18h" e o motivo, se houver
  espera ("o servidor está reservado até 14h"); se um tamanho menor começar antes, sugere;
- marcado: "Garantido: amanhã das 8h às 12h";
- horas agendadas na semana: "6 de 40 h usadas".

**Botão:** "Pedir sessão" ou "Marcar sessão". Enquanto o pedido vai à API, gira e diz "Pedindo
sessão…" ou "Marcando sessão…".

**Erros tratados:** `slot_taken` (recarrega os períodos: "Esse horário acabou de ser ocupado.
Escolha outro."), `project_locked`, `limit_exceeded`, `weekly_hours_exceeded`,
`too_many_sessions` ("Você já tem 2 sessões. Encerre uma para pedir outra.").

**Depois de pedir:** vai para Sessões, com o cartão novo em destaque e o aviso "Avisamos por e-mail
quando estiver pronta."

---

### 3. Sessões — `/scripts/sessoes` (aba Iniciar) e `/scripts/sessoes/historico`

**Para quê:** acompanhar, voltar às sessões e iniciar outra.

**Iniciar:** as sessões abertas, na fila ou marcadas (cartões abaixo) e, embaixo, **um cartão por
IDE** de `GET /v1/ides` (JupyterLab, RStudio, VS Code e Terminal; um IDE com `available` falso
aparece como "Em breve"). "Iniciar" leva à Nova sessão com o IDE escolhido. O Terminal prepara
pacotes R e Python e, como roda dentro do `tmux`, fechar a aba não para o que está rodando.

Faixa no topo quando houver reserva em vigor: "O servidor está reservado para um serviço externo
até 14h (16 de 24 CPUs)."

**Cartão por estado:**

| Estado | Mostra | Ações |
|---|---|---|
| `preparing` | "Preparando pacotes: 12 de 23" com barra | Cancelar |
| `queued` | posição, previsão, motivo traduzido; sugestão de tamanho menor | Pedir tamanho menor, Desistir |
| `scheduled` | "Começa amanhã às 8h, garantido" | Cancelar |
| `starting` | progresso real do JupyterHub ("iniciando o RStudio") | — |
| `ready` | tempo restante (barra), tamanho, "Continua ligada com a aba fechada" | **Abrir o RStudio** (abre `open_url` em aba nova), Pedir mais 1 h, Encerrar |
| `ready` ociosa | "Sem uso há 22 min. Será encerrada às 15h40 se continuar assim." | Voltar ao IDE |
| falha de pacotes | "3 pacotes não foram instalados: sf, terra, rgdal." com o log | Ver log |

Confirmação de "Encerrar" na própria tela: "Encerrar agora? O que não foi salvo se perde."

**Histórico** (aba própria): filtros de projeto e período; quando, IDE, projeto, pedido, **uso real
em barras** (pico de memória e núcleos médios contra o pedido), duração, fim, e o aviso "Pediu
mais que o necessário" quando `oversized`; o total de horas do período.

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
(reservas, janela da IA, sessões agendadas, agora), sessões de serviço abertas por estado. Ação
**Pausar novas sessões / Liberar**, com faixa explicando o efeito. Atualiza ao vivo
(`admin.queue_changed`), como Fila, Reservas e Histórico.

### 5. Fila completa — `/scripts/admin/fila`
Tabela: o quê (IDE, lote, reserva), projeto ou serviço, pessoa, classe, estado, detalhe, recursos.
Filtro por classe. Ações: mudar classe, +1 h, encerrar (confirmação na linha, com o motivo
registrado). Abaixo, as sessões de serviço abertas: serviço, quem pediu, estado (previsão na fila,
fim quando roda), recursos e encerrar com confirmação. Atualiza ao vivo (`admin.queue_changed`).

### 6. Prioridades e limites — `/scripts/admin/limites`
Classes com quanto cada uma pode ocupar; limites de sessão (núcleos, duração, simultâneas,
horas semanais, antecedência); projetos (quantos por pessoa, espaço de um projeto novo, dias sem
uso até apagar e aviso antes); inatividade (aviso e fim); folga sempre livre; janela da IA
(liga/desliga, horário); projetos com classe alta e data de volta. Ao lado dos núcleos por sessão,
o tamanho do nó de sessões no Slurm ("Nó: 22 núcleos · 100,9 GB", `node` de
`GET /v1/admin/settings`); um máximo acima dos núcleos do nó volta recusado no campo.

### 7. Reservas — `/scripts/admin/reservas`
Calendário da semana com reservas de serviços, janela da IA e sessões agendadas (sem nomes de
pessoas, só "sessão agendada"). Nova reserva com validações exibidas antes de confirmar (cota,
folga, sessões que seriam afetadas).

### 8. Serviços externos — `/scripts/admin/servicos`
Serviços vinculados (a conta nasce no authentik), cotas, uso na semana, avisos automáticos;
editar e suspender. Cada serviço lista só as opções ativas, na ordem em que são tentadas: arrastar
(ou as setas) muda a ordem, a primeira tem prioridade. Cada opção é imagem, um modelo e recursos
(GPUs, núcleos, minutos por sessão e ocioso); editar muda no lugar, aposentar pede confirmação e a
tira da lista. Opção nova entra no fim.

### 9. Histórico — `/scripts/admin/historico`
O que pessoas e serviços externos rodaram (`GET /v1/admin/history`): sessões, sessões de serviço,
lotes de IA e reservas de serviços, filtráveis por Todos / Pessoas / Serviços externos e período. Lote em
andamento: Cancelar. A IA não aparece em nenhuma tela das pessoas; `/scripts/admin/ia` redireciona
para cá.

### 10. Projetos e retenção — `/scripts/admin/projetos`
Projetos com tipo, membros (cada pessoa, com "Remover do projeto"), espaço, cota (editável),
último uso, dias até o encerramento, classe, internet. Ações: estender 30 dias, mudar cota, ligar
ou desligar a internet do projeto (confirmação que diz que, com internet, qualquer membro pode
enviar dados do projeto para fora; vale a partir da próxima sessão; auditado), remover um membro
(confirmação; recusado para o último membro e para quem tem sessão no projeto), encerrar (mesma
confirmação forte da pessoa). O admin não cria projetos nem convida: isso é das pessoas.

### 11. Software e internet — `/scripts/admin/software`
Versões das imagens de cada IDE; listas padrão de pacotes por IDE (editáveis); projetos com
internet liberada (atalho para a tela 10); limites do Git (tamanho de push, extensões recusadas).
Pacotes vêm sempre dos espelhos internos (plano, decisão 12.24).

### 12. Auditoria — `/scripts/admin/auditoria`
Tabela filtrável: quando, quem, ação, projeto ou serviço, detalhe. Eventos de arquivo aparecem
como contagem, tamanho e hash ("1 arquivo · 128 MB · sha256 9f2c…"); pushes como repositório,
commits, quantidade de arquivos e bytes. Aba "Saída": bloqueios e alertas de volume por sessão.
Exportar CSV.
