# Gates

`./balcao gates` roda tudo, sem parar na primeira falha, e termina com uma linha por violação: regra, arquivo e detalhe. `./balcao gates --so lint,tipos` roda só parte (`tipos`, `lint`, `testes`, `arquitetura`, `sobras`). Ferramenta que quebra conta como falha.

| Regra | O que barra | Como corrigir |
|---|---|---|
| G1 | erro de tipo | corrigir o tipo; `as` só na fronteira com dado externo |
| G2 | variável, import ou `any` sobrando; comentário de supressão | remover ou tipar; parâmetro obrigatório sem uso leva `_` na frente |
| G3 | teste unitário falhando ou `.only` esquecido | os testes rodam sem banco; use repositórios falsos |
| G4 | `http/` importando Prisma ou `repositories/` | passar pelo serviço |
| G5 | `process.env` ou `import.meta.env` fora de `config/` | exportar o valor de `config/` |
| G6 | `services/` importando Express, Multer ou `http/`, ou usando o tipo global `Express` | receber dados simples; lançar `AppError` |
| G7 | `openai` fora de `integrations/` | expor uma função em `api/src/integrations/ai-client.ts` |
| G8 | `web/` importando de `api/` | declarar no front o tipo do contrato |
| G9 | import circular, inclusive só de tipo | mover o que é comum para um terceiro módulo |
| G10 | arquivo, export ou dependência sem uso | apagar |
| P1 a P5 | regras próprias, abaixo | |

## Regras próprias

**P1: sem endereço ou caminho fixo da máquina.** `localhost`, `127.0.0.1` ou `/tmp/...` no código de `api/src/` e `web/src/`. O endereço `http://localhost:4000` estava repetido em três arquivos do front, e a pasta `/tmp/balcao/uploads` era a mesma para todos. Com duas cópias no ar, o front de uma falaria com a API da outra sem erro nenhum. Esses valores vêm de `config/`, sem padrão.

**P2: `@prisma/client` só em `repositories/`.** A G4 cobre só `http/`, mas o worker também criava o próprio `PrismaClient` e repetia as consultas. Com um dono só, conexão e consultas têm um lugar para mudar.

**P3: chamada de rede no front só em `web/src/api/`.** A tela de detalhe montava URL e cabeçalho de autenticação por conta própria para baixar anexos. É assim que um endereço esquecido sobrevive a uma mudança de configuração.

**P4: pastas e entradas fixas não somem.** O enunciado fixa pastas como `api/src/config/` e entradas como `web/src/main.tsx`. Um agente apagou uma delas sem querer durante a refatoração (veja `docs/incidentes.md`).

**P5: import dinâmico só com caminho que dá para ler no código.** Com `import(nome)`, em que `nome` vem de fora, nenhuma regra de camada tem como saber o que é carregado. Texto literal e `const` do próprio arquivo continuam valendo, e as outras regras os seguem.

## Ferramentas

- `harness/gates.mjs`: orquestra e formata a lista final.
- `harness/arquitetura.mjs`: G4 a G9 e P1 a P5, sobre a AST do TypeScript. Enxerga import de valor e de tipo, `export from`, `import()`, `require` e `import('x').Tipo`, inclusive em testes.
- `harness/eslint.config.mjs`: G2. Com `noInlineConfig`, `eslint-disable` não tem efeito.
- `harness/reporter-vitest.mjs`: G3. Leva para a lista também rejeição não tratada, com o arquivo do teste.
- `api/knip.json` e `web/knip.json`: G10. Arquivo que não é JS/TS é conferido em `harness/arquitetura.mjs`.

As ferramentas ficam em `harness/`, com `package.json` próprio, para não contarem como dependência de `api/` nem de `web/`.

## Hook

`.githooks/pre-commit` roda tipos, lint e arquitetura sobre o conteúdo do `git add`, e não sobre a pasta. Testes e sobras ficam para o comando completo.

## Testar os gates

```bash
bash kit-gates/verificar.sh . "./balcao gates"
```

Rode depois de mexer em qualquer configuração acima. Precisa do `git status` limpo e do `npm` na máquina.
