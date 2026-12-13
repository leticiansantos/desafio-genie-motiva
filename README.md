# Desafio Genie Motiva

App do **Desafio Genie** da Motiva: cada pessoa entra com o próprio login, **sem cadastro**, faz perguntas ao **Genie One**, diz se os dados foram úteis e sobe num ranking de duas etapas. O reconhecimento são os **badges** no próprio app e o ranking. Alguns badges e o nível Ouro só saem na **Etapa 2**, para as pessoas voltarem em janeiro.

A instalação acontece **dentro do workspace**, por um Git folder e um job do bundle. Nada roda na máquina de quem instala.

📄 Passo a passo completo: [docs/instalacao.pdf](docs/instalacao.pdf)

## Instalar

1. No workspace: **Workspace** → a sua pasta → **Create** → **Git folder**. Use a URL `https://github.com/leticiansantos/desafio-genie-motiva`.
2. Abra `databricks.yml` e clique em **Deploy**. Isso faz o deploy do bundle.
3. Em **Bundle resources**, rode o job **Desafio Genie Motiva · instalar**.
4. No fim, o job mostra o link do app e o que pede outro admin, com o comando exato.

Sem acesso ao GitHub: baixe o zip do repositório, importe no workspace e rode o notebook **Instalar** em serverless.

Pode rodar de novo quando quiser. A instalação atualiza o que existe e não apaga as perguntas, o feedback nem os pontos das pessoas.

## Pré-requisitos

- **Quem instala:** um admin do workspace, porque cria o app, o projeto Lakebase e o schema no catálogo.
- **Workspace:** Unity Catalog, Apps, Lakebase e um SQL warehouse serverless.
- **Genie One:** habilitado, com o MCP `system.ai.genie_one_mcp` no Unity Gateway. Os participantes precisam de **EXECUTE** nele. O instalador tenta dar esse acesso; se não conseguir, a permissão aparece como pendência no fim do job.
- **Sugestões de continuação (opcional):** depois de cada resposta, o app sugere até 3 perguntas sobre o mesmo assunto com o modelo `system.ai.llama-4-maverick` do AI Gateway, usando o login da pessoa. Sem acesso ao modelo, as sugestões apenas não aparecem. Para usar outro modelo, defina `MODELO_SUGESTOES` no `app.yaml`.

## Valores padrão

Os padrões ficam em [install/motiva-cliente.env](install/motiva-cliente.env):

| Valor | Padrão |
|---|---|
| Catálogo | `motiva_desafio_genie` (dados públicos em `motiva_geral`) |
| App | `desafio-genie-motiva` |
| Lakebase | `desafio-genie-motiva` |
| Participantes | grupo `users`, que vira `account users` nos GRANTs |
| Embaixadores | vazio, que vale quem instala: preencha os e-mails no job |
| Etapa 1 | 01/12 a 24/12 |
| Etapa 2 | 05/01 a 27/01 |

Os campos do job valem mais que o arquivo.

## O que a instalação cria

| Recurso | Para quê |
|---|---|
| Schema `motiva_geral` com 6 tabelas públicas | Dados oficiais e públicos da Motiva, para as sugestões de perguntas |
| Genie space "Motiva em números (informações públicas)" | Agente sobre essas tabelas, que o Genie One também usa |
| Projeto Lakebase | Acessos, perguntas, feedback, destaques e pontos (os badges saem desses dados) |
| App `desafio-genie-motiva` | Chat pelo Genie One com o token da pessoa (OBO), ranking e tela dos embaixadores |
| Permissões | Participantes e embaixadores no app, no agente e no warehouse; leitura dos dados públicos |

## Como funciona a pontuação

| Etapa | Pontos |
|---|---|
| **Etapa 1** | 10 por pergunta respondida (até 5 por dia); +2 por critério de qualidade (período, métrica, recorte, foco); +2 pelo feedback; +30 na 10ª pergunta |
| **Etapa 2** | A mesma base da Etapa 1, sem o bônus da 10ª, mais +5 por aprofundar na mesma conversa, +10 por dia ativo e +50 se a pergunta for destaque dos embaixadores |

Regras gerais:

- Pergunta repetida não pontua.
- Só contam as respostas do Genie One na conta da própria pessoa.
- Em caso de empate, fica à frente quem chegou antes ao total.

## Badges

Os badges ficam no perfil de cada pessoa e aparecem no ranking. Só contam as perguntas que pontuam.

| Badge | Como ganha |
|---|---|
| 🌱 Primeira pergunta | A primeira pergunta que pontua |
| 🔍 Explorador(a) | 10 perguntas que pontuam |
| 🎯 Pergunta certeira | Uma pergunta com os 4 critérios: período, métrica, recorte e foco |
| 🧠 Mestre das perguntas | 10 perguntas com 3 ou mais critérios |
| 💬 Voz dos dados | Dizer se os dados foram úteis em 10 respostas |
| 🧭 Aprofundador(a) · *Etapa 2* | 3 perguntas seguidas na mesma conversa |
| 📅 Constância · *Etapa 2* | Perguntar em 5 dias diferentes |
| ⭐ Destaque · *Etapa 2* | Uma pergunta escolhida pelos embaixadores; quem fez a mesma pergunta ganha o destaque automaticamente |
| 🏁 Duas etapas | Perguntar na Etapa 1 e voltar na Etapa 2 |
| 🥉 Bronze · 🥈 Prata · 🥇 Ouro | 100, 250 e 500 pontos; o Ouro também exige o badge Duas etapas |

Na aba **Embaixadores** ficam os usuários únicos no total, em dezembro e em janeiro (só quem fez pergunta), as perguntas por mês, os participantes separados entre quem perguntou pelo app e quem só acessou, e as perguntas com filtros e destaques. O CSV **Pontos e badges** lista cada pessoa com o nível e os badges conquistados.
