# Balcão: guia para agentes

Central de chamados: `api/` (Express + Prisma, mais o worker de triagem), `web/` (React + Vite), Postgres.
Tudo passa pelo `./balcao`, que roda em container. Não rode `npm`, `docker compose` ou `prisma` direto.

## Ciclo de trabalho

```bash
./balcao subir         # banco, API, worker e front desta cópia; pode repetir
./balcao gates         # todas as verificações; rode antes de dizer que terminou
./balcao caixa-preta   # contrato da API, contra esta cópia no ar
./balcao derrubar      # só esta cópia; --limpar também apaga banco e anexos dela
```

- `./balcao info` mostra os endereços. As portas mudam de cópia para cópia: nunca suponha 4000 ou 5173.
- Porta ocupada não é problema seu: a subida escolhe outra. Nunca mate processos para liberar porta.
- API, worker e front recarregam sozinhos quando o código muda.
- Logs: `./balcao compose logs api` (ou `worker`, `web`, `db`).
- npm: `./balcao npm <pasta> <args>`, com pasta `api`, `web` ou `harness`. Ex.: `./balcao npm api test`.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Regras de camada (os gates cobram)

- `api/src/http/` fala com `api/src/services/`, nunca com `api/src/repositories/` nem com o Prisma.
- `api/src/services/` não conhece Express, Multer nem `api/src/http/`; erro de negócio é `AppError`, de `api/src/domain/errors.ts`.
- `@prisma/client` só em `api/src/repositories/`; `openai` só em `api/src/integrations/`.
- `api/src/main.ts` é o único lugar que liga repositórios, serviços e HTTP.
- Ambiente só em `api/src/config/` e `web/src/config/`, sem endereço fixo no código.
- `web/` não importa nada de `api/`, nem tipo; chamadas de rede ficam em `web/src/api/`.
- Sem `any`, sem import circular, sem sobra (arquivo, export ou dependência) e sem comentário de supressão.

## O que não muda

Rotas, corpos, status e códigos de erro da API: a pasta `blackbox/` é o contrato. A IA fica em modo fake por padrão.

## Onde está o detalhe

- `docs/arquitetura.md`: camadas e receita para rota, serviço e variável nova.
- `docs/ambiente.md`: como as cópias são isoladas e o que fazer quando a subida falha.
- `docs/gates.md`: cada regra, o motivo e como corrigir.
- `docs/incidentes.md`: erros que agentes já cometeram aqui. Errou de um jeito novo? Mude o harness e registre.
