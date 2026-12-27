// Regras de fronteira (G4 a G9 e P1 a P5), lidas da AST do TypeScript.
// Conta toda forma de import: valor, só de tipo, export-from, import(), require e import('x').Tipo.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const EXTENSOES = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/
// Só a saída de build da raiz de cada projeto: uma pasta "dist" dentro de src/ é código como outro qualquer.
const ehBuild = (pasta) => /(^|\/)(api|web)\/dist$/.test(pasta)

const CAMINHOS_FIXOS = [
  ...['config', 'domain', 'http', 'services', 'repositories', 'integrations'].map((pasta) => `api/src/${pasta}`),
  ...['api/src/main.ts', 'api/src/jobs/triage-worker.ts', 'web/src', 'web/src/main.tsx'],
]

const dentro = (arquivo, pasta) => arquivo === pasta || arquivo.startsWith(`${pasta}/`)

function listar(pasta, extensoes = EXTENSOES) {
  if (!existsSync(pasta)) return []
  return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
    const caminho = path.join(pasta, item.name)
    if (item.isDirectory()) return item.name === 'node_modules' || ehBuild(caminho) ? [] : listar(caminho, extensoes)
    return extensoes.test(item.name) ? [caminho] : []
  })
}

function nomeDoPacote(especificador) {
  const partes = especificador.split('/')
  const nome = especificador.startsWith('@') ? partes.slice(0, 2).join('/') : partes[0]
  if (nome === '.prisma') return '@prisma/client'
  return nome.startsWith('@types/') ? nome.slice('@types/'.length) : nome
}

function criarResolvedor(raiz, projeto) {
  const config = path.join(raiz, projeto, 'tsconfig.json')
  const lido = ts.readConfigFile(config, ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(lido.config ?? {}, ts.sys, path.dirname(config))
  const cache = ts.createModuleResolutionCache(raiz, (x) => x, options)

  return (especificador, arquivo) => {
    const limpo = especificador.replace(/[?#].*$/, '')
    const achado = ts.resolveModuleName(limpo, arquivo, options, ts.sys, cache).resolvedModule?.resolvedFileName
    const pacotes = new Set()
    let local = null
    if (achado?.includes('/node_modules/')) {
      pacotes.add(nomeDoPacote(achado.split('/node_modules/').pop()))
    } else if (achado) {
      local = path.relative(raiz, achado)
    } else if (/^\.{0,2}\//.test(limpo) || limpo === '.' || limpo === '..') {
      // Não resolveu (ex.: .css, .json ou caminho quebrado): vale o caminho escrito.
      local = path.relative(raiz, path.resolve(path.dirname(arquivo), limpo))
    }
    if (!/^[./]/.test(limpo)) pacotes.add(nomeDoPacote(limpo))
    return { local, pacotes }
  }
}

const ehTexto = (no) => no !== undefined && ts.isStringLiteralLike(no)
const nomeAcessado = (no) => {
  if (ts.isPropertyAccessExpression(no)) return no.name.text
  if (ts.isElementAccessExpression(no) && ehTexto(no.argumentExpression)) return no.argumentExpression.text
  return null
}

// `x.env`, `x['env']`, `const { env } = x`, `const p = x`: qualquer uso de x que não seja
// ler direto outra propriedade conta como acesso ao ambiente.
function usaEnv(no) {
  const pai = no.parent
  const acesso = (ts.isPropertyAccessExpression(pai) || ts.isElementAccessExpression(pai)) && pai.expression === no
  return !acesso || [null, 'env'].includes(nomeAcessado(pai))
}

function analisar(raiz, arquivo, resolver) {
  const texto = readFileSync(arquivo, 'utf8')
  const fonte = ts.createSourceFile(arquivo, texto, ts.ScriptTarget.Latest, true)
  const linhaDe = (pos) => fonte.getLineAndCharacterOfPosition(pos).line + 1
  const fatos = { arquivo: path.relative(raiz, arquivo), imports: [], env: [], enderecos: [], rede: [], express: [], calculados: [] }
  const processos = new Set(['process'])

  // Inicializador do const que o identificador enxerga, do escopo mais próximo para fora.
  function constanteDe(id) {
    for (let escopo = id.parent; escopo; escopo = escopo.parent) {
      if (escopo.parameters?.some((p) => p.name.getText(fonte) === id.text)) return null
      for (const instrucao of escopo.statements ?? []) {
        if (!ts.isVariableStatement(instrucao)) continue
        const { flags, declarations } = instrucao.declarationList
        const achada = declarations.find((d) => ts.isIdentifier(d.name) && d.name.text === id.text)
        if (achada) return flags & ts.NodeFlags.Const && achada.initializer ? achada.initializer : null
      }
    }
    return null
  }

  // Valor de uma expressão de texto feita só de literais e const do próprio arquivo; null se não der para saber.
  function valorDe(no, vistos = new Set()) {
    if (vistos.has(no)) return null
    vistos = new Set(vistos).add(no)
    if (ehTexto(no)) return no.text
    if (ts.isParenthesizedExpression(no) || ts.isAsExpression(no) || ts.isSatisfiesExpression(no)) return valorDe(no.expression, vistos)
    if (ts.isIdentifier(no)) {
      const inicial = constanteDe(no)
      return inicial ? valorDe(inicial, vistos) : null
    }
    if (ts.isTemplateExpression(no)) {
      const partes = no.templateSpans.map((s) => [valorDe(s.expression, vistos), s.literal.text])
      return partes.some(([v]) => v === null) ? null : no.head.text + partes.flat().join('')
    }
    if (ts.isBinaryExpression(no) && no.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const [a, b] = [valorDe(no.left, vistos), valorDe(no.right, vistos)]
      return a === null || b === null ? null : a + b
    }
    return null
  }

  const importar = (especificador, pos) =>
    fatos.imports.push({ especificador, linha: linhaDe(pos), ...resolver(especificador, arquivo) })

  for (const ref of fonte.referencedFiles) importar(/^[./]/.test(ref.fileName) ? ref.fileName : `./${ref.fileName}`, ref.pos)
  for (const ref of fonte.typeReferenceDirectives) importar(ref.fileName, ref.pos)

  // `import proc from 'node:process'`: o nome local vale como process.
  for (const no of fonte.statements) {
    if (!ts.isImportDeclaration(no) || !/^(node:)?process$/.test(no.moduleSpecifier.text)) continue
    const clausula = no.importClause
    if (clausula?.name) processos.add(clausula.name.text)
    const nomes = clausula?.namedBindings
    if (nomes && ts.isNamespaceImport(nomes)) processos.add(nomes.name.text)
    if (nomes && ts.isNamedImports(nomes)) {
      for (const item of nomes.elements) {
        const original = (item.propertyName ?? item.name).text
        if (original === 'env') fatos.env.push({ linha: linhaDe(item.getStart()), tipo: 'process' })
        if (original === 'default') processos.add(item.name.text)
      }
    }
  }

  // Regra estrita de propósito: process já é global, e um módulo carregado assim pode ter o env lido em qualquer lugar.
  const carregarProcess = (no) => {
    const detalhe = 'carrega o módulo process dinamicamente; use o global process, sem env'
    fatos.env.push({ linha: linhaDe(no.getStart()), tipo: 'process', detalhe })
  }

  function visitar(no) {
    if ((ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) && no.moduleSpecifier) {
      importar(no.moduleSpecifier.text, no.getStart())
      if (ts.isImportDeclaration(no)) return
    }
    if (ts.isExternalModuleReference(no) && ehTexto(no.expression)) {
      importar(no.expression.text, no.getStart())
      if (/^(node:)?process$/.test(no.expression.text)) carregarProcess(no)
    }
    if (ts.isImportTypeNode(no) && ts.isLiteralTypeNode(no.argument)) importar(no.argument.literal.text, no.getStart())
    if (ts.isCallExpression(no)) {
      const alvo = no.expression
      const texto = alvo.getText(fonte)
      const carrega =
        alvo.kind === ts.SyntaxKind.ImportKeyword || /(^|\.)require(\.resolve)?$/.test(texto) || texto === 'vi.importActual'
      if (carrega && no.arguments[0]) {
        const especificador = valorDe(no.arguments[0])
        if (especificador === null) fatos.calculados.push({ linha: linhaDe(no.getStart()) })
        else importar(especificador, no.getStart())
        if (/^(node:)?process$/.test(especificador ?? '')) carregarProcess(no)
      }
      if (texto === 'import.meta.glob' && no.arguments[0]) {
        const padroes = ts.isArrayLiteralExpression(no.arguments[0]) ? no.arguments[0].elements : [no.arguments[0]]
        for (const p of padroes) if (ehTexto(p)) importar(p.text, no.getStart())
      }
    }

    const linha = linhaDe(no.getStart(fonte))
    if (ts.isMetaProperty(no) && no.keywordToken === ts.SyntaxKind.ImportKeyword && usaEnv(no)) {
      fatos.env.push({ linha, tipo: 'import.meta' })
    }
    const global = (n) => ts.isIdentifier(n) && ['globalThis', 'global', 'window', 'self'].includes(n.text)
    if (nomeAcessado(no) === 'process' && global(no.expression) && usaEnv(no)) fatos.env.push({ linha, tipo: 'process' })

    if (ts.isIdentifier(no)) {
      const pai = no.parent
      const soNome =
        (ts.isPropertyAccessExpression(pai) && pai.name === no) ||
        (ts.isQualifiedName(pai) && pai.right === no) ||
        ((ts.isPropertyAssignment(pai) || ts.isPropertySignature(pai) || ts.isPropertyDeclaration(pai)) && pai.name === no)
      if (!soNome) {
        if (processos.has(no.text) && usaEnv(no)) fatos.env.push({ linha, tipo: 'process' })
        if (['fetch', 'XMLHttpRequest', 'EventSource', 'WebSocket'].includes(no.text)) fatos.rede.push({ linha, nome: no.text })
        if (no.text === 'Express') fatos.express.push({ linha })
      } else if (no.text === 'fetch' && ts.isPropertyAccessExpression(pai) && global(pai.expression)) {
        fatos.rede.push({ linha, nome: 'fetch' })
      }
    }

    const textoFixo = ts.isStringLiteralLike(no) || ts.isTemplateHead(no) || ts.isTemplateMiddle(no) || ts.isTemplateTail(no) || ts.isJsxText(no)
    if (textoFixo && /\b(localhost|127\.0\.0\.1|0\.0\.0\.0)\b|\[::1\]|^(file:\/\/)?\/(tmp|var)\//.test(no.text)) {
      fatos.enderecos.push({ linha })
    }
    ts.forEachChild(no, visitar)
  }
  visitar(fonte)

  // Tags do JSDoc que fazem o knip ignorar um export sem uso.
  const etiqueta = /(?<=^|[\s*/])@(public|beta|alias|internal|knipignore)\b/m.exec(texto)
  fatos.escondido = etiqueta ? { linha: linhaDe(etiqueta.index), nome: `@${etiqueta[1]}` } : null
  return fatos
}

// Tarjan: cada componente com mais de um arquivo (ou que importa a si mesmo) é um ciclo.
function ciclos(grafo) {
  const indice = new Map()
  const baixo = new Map()
  const pilha = []
  const achados = []
  function visitar(v) {
    indice.set(v, indice.size)
    baixo.set(v, indice.get(v))
    pilha.push(v)
    for (const w of grafo.get(v)) {
      if (!indice.has(w)) {
        visitar(w)
        baixo.set(v, Math.min(baixo.get(v), baixo.get(w)))
      } else if (pilha.includes(w)) {
        baixo.set(v, Math.min(baixo.get(v), indice.get(w)))
      }
    }
    if (baixo.get(v) !== indice.get(v)) return
    const grupo = pilha.splice(pilha.indexOf(v))
    if (grupo.length > 1 || grafo.get(v).has(v)) achados.push(grupo.sort())
  }
  for (const v of grafo.keys()) if (!indice.has(v)) visitar(v)
  return achados
}

export function verificarArquitetura(raiz) {
  const violacoes = []
  const fatos = ['api', 'web'].flatMap((projeto) => {
    const resolver = criarResolvedor(raiz, projeto)
    return listar(path.join(raiz, projeto)).map((arquivo) => analisar(raiz, arquivo, resolver))
  })

  for (const { arquivo, imports, env, enderecos, rede, express, calculados, escondido } of fatos) {
    const em = (pasta) => dentro(arquivo, pasta)
    const acusar = (regra, linha, detalhe) => violacoes.push({ regra, arquivo, detalhe: `linha ${linha}: ${detalhe}` })

    for (const { especificador, linha, local, pacotes } of imports) {
      const importa = (pasta) => local !== null && dentro(local, pasta)
      const cita = `importa "${especificador}"`
      if (em('api/src/http') && (pacotes.has('@prisma/client') || importa('api/src/repositories'))) acusar('G4', linha, cita)
      if (em('api/src/services') && (pacotes.has('express') || pacotes.has('multer') || importa('api/src/http'))) {
        acusar('G6', linha, cita)
      }
      if (!em('api/src/integrations') && pacotes.has('openai')) acusar('G7', linha, cita)
      if (em('web') && (importa('api') || pacotes.has('balcao-api'))) acusar('G8', linha, cita)
      if (em('api/src') && !em('api/src/http') && !em('api/src/repositories') && pacotes.has('@prisma/client')) {
        acusar('P2', linha, `${cita} fora de repositories/`)
      }
      if (em('web/src') && !em('web/src/api') && pacotes.has('axios')) acusar('P3', linha, `${cita} fora de web/src/api/`)
    }
    for (const { linha, tipo, detalhe } of env) {
      const proibido = tipo === 'process' ? em('api/src') && !em('api/src/config') : em('web/src') && !em('web/src/config')
      if (proibido) acusar('G5', linha, detalhe ?? `lê ${tipo}.env fora de config/`)
    }
    if (em('api/src/services')) for (const { linha } of express) acusar('G6', linha, 'usa o tipo global Express')
    if (em('api/src') || em('web/src')) {
      for (const { linha } of enderecos) acusar('P1', linha, 'endereço ou caminho fixo da máquina; receba de config/')
    }
    if (em('web/src') && !em('web/src/api')) {
      for (const { linha, nome } of rede) acusar('P3', linha, `usa ${nome} fora de web/src/api/`)
    }
    for (const { linha } of calculados) acusar('P5', linha, 'import com caminho calculado: nenhuma regra de camada consegue conferir')
    if (escondido) acusar('G10', escondido.linha, `${escondido.nome} esconde export sem uso`)
  }

  const analisados = new Set(fatos.map((f) => f.arquivo))
  const grafo = new Map(
    fatos.map((f) => [f.arquivo, new Set(f.imports.map((i) => i.local).filter((alvo) => analisados.has(alvo)))]),
  )
  for (const grupo of ciclos(grafo)) {
    for (const arquivo of grupo) {
      const outros = grupo.filter((a) => a !== arquivo).map((a) => path.basename(a))
      violacoes.push({ regra: 'G9', arquivo, detalhe: outros.length ? `ciclo com ${outros.join(', ')}` : 'importa a si mesmo' })
    }
  }

  // O knip só acusa módulos JS/TS. Os outros arquivos (CSS, imagem, JSON) precisam ser importados por alguém.
  const usados = new Set(fatos.flatMap((f) => f.imports.map((i) => i.local)))
  const outros = ['api/src', 'web/src'].flatMap((pasta) => listar(path.join(raiz, pasta), /^(?!.*\.([mc]?[tj]s|[tj]sx)$)/))
  for (const arquivo of outros.filter((a) => a.endsWith('.css'))) {
    for (const [, alvo] of readFileSync(arquivo, 'utf8').matchAll(/(?:@import\s+|url\()\s*(?:url\()?["']?([^"')\s;]+)/g)) {
      usados.add(path.relative(raiz, path.resolve(path.dirname(arquivo), alvo)))
    }
  }
  for (const arquivo of outros.map((a) => path.relative(raiz, a))) {
    if (!usados.has(arquivo)) violacoes.push({ regra: 'G10', arquivo, detalhe: 'arquivo sem uso' })
  }

  for (const caminho of CAMINHOS_FIXOS) {
    if (!existsSync(path.join(raiz, caminho))) violacoes.push({ regra: 'P4', arquivo: caminho, detalhe: 'pasta ou entrada fixa sumiu' })
  }
  return violacoes
}
