# Registro de incidentes

Erros reais cometidos por agentes neste repositório e a mudança no harness que impede cada um de se repetir. Errou de um jeito novo? Mude o harness primeiro, registre depois.

## 1. A pasta `api/src/config/` sumiu na refatoração

- **Agente:** Claude Code.
- **O que aconteceu:** ao dividir `config/env.ts`, o agente rodou `git rm` no único arquivo da pasta. O Git apagou a pasta junto, e os cinco arquivos novos falharam ao ser criados. Nenhum gate dizia que uma pasta fixa tinha sumido; só apareceram erros indiretos de import.
- **Mudança:** regra P4, que acusa pelo nome qualquer pasta ou entrada fixa ausente.
- **Commit:** `dc6d431`

## 2. Remover uma dependência reescreveu o lockfile

- **Agente:** Claude Code.
- **O que aconteceu:** ao tirar o `lodash`, o `npm uninstall` também mexeu no campo `"peer"` de dezenas de pacotes do `api/package-lock.json`. O diff de 7 linhas virou um de quase 90, com ruído que esconderia uma troca de versão.
- **Mudança:** `./balcao npm` passa por `harness/limpar-lock.mjs`, que devolve os metadados originais dos pacotes que não mudaram.
- **Commit:** `87ae084`

## 3. Rodar os gates derrubou a API da cópia

- **Agente:** Claude Code.
- **O que aconteceu:** para reinstalar dependências com segurança, o agente fez o `./balcao` parar API, worker e front antes do `npm ci`, mas só a subida os religava. Depois de mudar uma dependência, um simples `./balcao gates` deixava o ambiente fora do ar, sem aviso.
- **Mudança:** o script anota o que estava rodando e religa depois da instalação.
- **Commit:** `320a149`

## 4. A G10 não via um CSS órfão

- **Agente:** Claude Code.
- **O que aconteceu:** o agente incluiu `.css` na configuração do knip e deu a regra por coberta. Ao plantar um `web/src/v10c.css` que ninguém importa, os gates não o citaram: o knip só acusa módulos JS e TS.
- **Mudança:** `harness/arquitetura.mjs` acusa, como G10, qualquer outro arquivo de `api/src/` e `web/src/` que ninguém importa.
- **Commit:** `5970c71`

## 5. Duas worktrees subindo juntas: uma abortava

- **Agente:** Claude Code.
- **O que aconteceu:** a subida grava `core.hooksPath` no `.git/config`, que as worktrees dividem. Com duas subidas ao mesmo tempo, uma achou o arquivo travado e parou com `could not lock config file`. O teste anterior, uma subida depois da outra, não mostrava o problema.
- **Mudança:** `./balcao` só grava se o valor for outro e, se o arquivo estiver travado, tenta de novo.
- **Commit:** `ac80c37`

## 6. Os gates só viam a forma óbvia da violação

- **Agente:** Claude Code; as brechas foram achadas pelo Codex na revisão.
- **O que aconteceu:** o agente deu os gates por prontos com o kit inteiro barrado, mas `const p = 'openai'; import(p)` passava pela G7, uma pasta `dist` dentro de `src/` ficava fora de tudo e um export sobrando em arquivo de teste não aparecia na G10.
- **Mudança:** `harness/arquitetura.mjs` segue constantes, a exclusão vale só para `api/dist` e `web/dist`, os testes entraram na análise do knip e a regra P5 recusa o que não dá para conferir.
- **Commit:** `ccd8472`
