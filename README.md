# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.
- `harness/`, `kit-gates/` e `.githooks/`: gates, teste dos gates e hook do Git.
- `docs/`: [arquitetura](docs/arquitetura.md), [ambiente](docs/ambiente.md), [gates](docs/gates.md) e [incidentes](docs/incidentes.md).

Agentes começam pelo [AGENTS.md](AGENTS.md).

## Como rodar

Pré-requisitos: Linux ou macOS (no Windows, WSL), Git e Docker com `docker compose`. O Node roda em container; só o `kit-gates/` usa o `npm` da máquina.

Subir, a partir de um clone limpo:

```bash
./balcao subir
```

Não há outro passo. O comando instala as dependências, cria e migra o banco, roda a seed, ativa o hook do Git, sobe API, worker e front e informa o que é desta cópia:

```
Balcão no ar.
  Front:   http://localhost:28750
  API:     http://localhost:28749
  Banco:   postgresql://balcao:balcao@localhost:28751/balcao_805845ee
  Anexos:  /caminho/da/copia/.balcao/anexos
  Projeto: balcao-copia-a-805845ee
```

Pode rodar de novo quando quiser, sem derrubar antes. `./balcao info` repete os endereços.

Rodar os gates:

```bash
./balcao gates
```

Derrubar esta cópia, sem afetar as outras:

```bash
./balcao derrubar
```

O banco e os anexos ficam guardados para a próxima subida. Para apagá-los também, por exemplo antes de remover uma worktree:

```bash
./balcao derrubar --limpar
```

Para trabalhar em paralelo, crie uma worktree e suba nela também:

```bash
git worktree add ../balcao-2 && cd ../balcao-2 && ./balcao subir
```

Testes que precisam da cópia no ar: `./balcao caixa-preta` (contrato da API) e `./balcao integracao` (repositórios, num banco à parte). `./balcao ajuda` lista todos os comandos.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`./balcao gates` roda todas as verificações, mesmo quando uma falha, e termina com uma linha por violação (`G4 api/src/http/routes/stats.ts linha 2: ...`). Sai com código diferente de zero se houver qualquer uma.

| Regra | O que garante | Ferramenta |
|---|---|---|
| G1 | zero erro de tipo em `api/` e `web/` | TypeScript (`tsc --noEmit`) |
| G2 | lint sem erro nem aviso: nada sem uso, sem `any`, sem supressão | ESLint + typescript-eslint |
| G3 | testes unitários da API passam | Vitest |
| G4 | `api/src/http/` não importa Prisma nem `repositories/` | `harness/arquitetura.mjs` |
| G5 | `process.env` e `import.meta.env` só em `config/` | `harness/arquitetura.mjs` |
| G6 | `api/src/services/` não importa Express, Multer nem `http/` | `harness/arquitetura.mjs` |
| G7 | `openai` só em `api/src/integrations/` | `harness/arquitetura.mjs` |
| G8 | `web/` não importa nada de `api/` | `harness/arquitetura.mjs` |
| G9 | nenhum import circular | `harness/arquitetura.mjs` |
| G10 | nenhum arquivo, export ou dependência sem uso | knip; arquivos que não são JS/TS, `harness/arquitetura.mjs` |
| P1 | nenhum endereço ou caminho fixo da máquina em `api/src/` e `web/src/` | `harness/arquitetura.mjs` |
| P2 | `@prisma/client` só em `api/src/repositories/` | `harness/arquitetura.mjs` |
| P3 | chamada de rede no front só em `web/src/api/` | `harness/arquitetura.mjs` |
| P4 | pastas e entradas fixas não somem | `harness/arquitetura.mjs` |
| P5 | nenhum `import()` ou `require()` com caminho calculado em tempo de execução | `harness/arquitetura.mjs` |

`harness/arquitetura.mjs` lê a AST com o compilador do TypeScript, porque G6 e G8 contam também imports só de tipo, que somem na compilação. A motivação das regras P1 a P5 está em [docs/gates.md](docs/gates.md#regras-próprias).

O hook `.githooks/pre-commit` roda tipos, lint e arquitetura antes de cada commit, sobre o que está no `git add`.

### Exemplos de violação das regras próprias

P1, P2, P3 e P5 têm exemplos no formato do kit, em `kit-gates/violacoes/P0*`. Com o `git status` limpo, cada comando planta a violação, roda os gates e desfaz:

```bash
bash kit-gates/verificar.sh . "./balcao gates" P1
```

```bash
bash kit-gates/verificar.sh . "./balcao gates" P2
```

```bash
bash kit-gates/verificar.sh . "./balcao gates" P3
```

```bash
bash kit-gates/verificar.sh . "./balcao gates" P5
```

O resultado esperado é `barrada`. Sem a regra no fim, o kit roda as violações de G1 a G10 e as próprias.

O exemplo da P4 é um patch, porque a violação é a falta de um arquivo:

```bash
git apply harness/exemplos/P4-entrada-fixa-renomeada.patch
```

```bash
./balcao gates
```

A lista final traz `P4 web/src/main.tsx`. Para desfazer:

```bash
git apply -R harness/exemplos/P4-entrada-fixa-renomeada.patch
```

## Decisões

**Isolamento das cópias.** Cada cópia é um projeto do Docker Compose, com nome derivado do caminho da pasta. Ela tem o próprio Postgres, a própria base, o próprio worker, os anexos em `.balcao/anexos` e portas livres escolhidas na primeira subida. Um Postgres por cópia custa um pouco mais de memória do que uma base por cópia, mas derrubar uma não tem como afetar a outra. Tudo roda em container para que a versão do Node e os binários do Prisma sejam os mesmos em qualquer máquina, sem processo solto para matar. Detalhes em [docs/ambiente.md](docs/ambiente.md).

**Correção das violações.** Os gates vieram antes, com 91 violações, e a lista guiou a correção:

- G4: as rotas viraram funções que recebem serviços prontos, e `main.ts` monta tudo. Saúde, estatísticas e sugestão de resposta ganharam serviço próprio.
- G6: os serviços lançam `AppError`, de `domain/`, com um código. `http/errors.ts` traduz o código para o mesmo status de antes.
- G5 e P1: a configuração foi dividida por assunto, e os endereços perderam o valor padrão.
- G7: a sugestão de resposta repetia o cliente da OpenAI na rota e agora usa o de `integrations/`. Ficou o texto de prompt que já estava lá.
- G8: o front declara os tipos do contrato que usa.
- G9: a formatação da referência do chamado foi para o serviço de notificação, o que desfez o ciclo.
- G10: saíram `utils/legacy-sla.ts`, `lodash`, `axios` e os exports sem uso.
- Seed: usa `upsert`, com id fixo nos chamados de exemplo.

A API responde como antes. Além da suíte caixa-preta, 62 respostas da versão original e da nova foram comparadas lado a lado, incluindo entradas malformadas, sem diferença.

**Documentação para agentes.** O `CLAUDE.md` antigo citava pastas e comandos que não existem (`controllers/`, `npm run migrate`) e mandava usar `any` e `kill -9`. Hoje ele só aponta para o `AGENTS.md`, um índice de até 60 linhas. O detalhe foi para `docs/`, e o que dava para verificar por máquina virou gate em vez de texto.

## Registro de incidentes

[docs/incidentes.md](docs/incidentes.md): erros que agentes cometeram neste trabalho e o commit que impede cada um de se repetir.
