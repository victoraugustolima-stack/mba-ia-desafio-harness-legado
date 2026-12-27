# Arquitetura

```
main.ts ──> http/ ──> services/ ──> repositories/ ──> Postgres
   │                     │
   │                     └──> integrations/ (IA fake ou OpenAI)
   └── cria repositórios e serviços e entrega ao HTTP

jobs/triage-worker.ts ──> repositories/ e integrations/   (processo separado da API)
```

- `domain/`: tipos e `AppError`. Todos podem importar.
- `config/`: um arquivo por assunto, para que um teste unitário não precise de variáveis que não usa. `DATABASE_URL`, por exemplo, só é exigida por quem importa `config/database.ts`.
- `services/`: regras de negócio. Recebem as dependências pelo construtor e, por isso, os testes usam repositórios falsos.
- `http/`: valida a forma da requisição, chama o serviço e monta a resposta. `http/errors.ts` traduz o código do `AppError` para o status HTTP.

## Receitas

**Rota nova**: crie o método no serviço e a rota em `api/src/http/routes/`, dentro da função que recebe o serviço. Se o serviço for novo, crie-o em `api/src/main.ts` e acrescente-o a `Services` em `api/src/http/app.ts`.

**Consulta nova**: método no repositório, em `api/src/repositories/`. Os tipos devolvidos vêm de `domain/`, não do Prisma.

**Código de erro novo**: acrescente a `ErrorCode` em `api/src/domain/errors.ts`. O compilador passa a cobrar o status em `api/src/http/errors.ts`.

**Variável de ambiente nova**: leia em `config/` e defina em `docker-compose.yml`. Se for endereço, porta ou pasta, não dê valor padrão no código.

**Migration**: com a cópia no ar, altere `api/prisma/schema.prisma` e rode, trocando `nome` pelo nome da migration:

```bash
./balcao compose run --rm -w /repo/api ferramentas npx prisma migrate dev --name nome
```
