# Ambiente

## Como uma cópia é isolada

Tudo deriva do caminho da pasta. O `./balcao` calcula um hash do caminho absoluto e usa esse hash em:

| Recurso | Como fica separado |
|---|---|
| Containers, rede e volume | nome de projeto do Compose, `balcao-<pasta>-<hash>` |
| Banco | um Postgres por cópia, com a base `balcao_<hash>` |
| Portas | escolhidas livres na primeira subida e guardadas em `.balcao/portas` |
| Anexos | `.balcao/anexos` dentro da cópia |
| Worker | um por cópia, ligado ao banco dela |
| Front | recebe em `VITE_API_URL` o endereço da API da mesma cópia; a API libera no CORS só o front dela |

A pasta `.balcao/` é ignorada pelo Git. As portas se mantêm entre subidas e só mudam se outro processo as tomar.

## O que a subida faz

1. Ativa o hook (`core.hooksPath` em `.githooks`).
2. Instala dependências com `npm ci`, só se o lockfile, o schema do Prisma ou a plataforma mudou (`harness/instalar.mjs`).
3. Escolhe portas, sobe o Postgres, aplica as migrations e roda a seed.
4. Sobe API, worker e front, espera responderem e mostra os endereços.

A seed é idempotente: as contas voltam à senha original e os chamados de exemplo, que têm id fixo, não são duplicados nem sobrescritos.

O `node_modules` é instalado dentro do container Linux. Num Mac, não use esses binários direto: rode pelo `./balcao npm`.

## Quando algo falha

- **"o Docker não enxerga a pasta"**: a cópia está fora das pastas compartilhadas com o Docker. No Colima, por exemplo, só a pasta do usuário é compartilhada.
- **A subida falhou**: a saída já traz os últimos logs. Para ver mais, `./balcao compose logs`.
- **Banco num estado estranho**: `./balcao derrubar --limpar` e `./balcao subir` recomeçam do zero, só nesta cópia.
- **Vai apagar uma worktree**: rode `./balcao derrubar --limpar` nela antes. O volume do banco fica no Docker, não na pasta.

## IA real

`AI_MODE=openai OPENAI_API_KEY=... ./balcao subir`. Sem isso, a IA é a fake, que não precisa de chave.
