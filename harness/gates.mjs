// Roda todas as verificações, sem parar na primeira falha, e lista uma linha por violação: "<regra> <arquivo> <detalhe>".
// Uso: node harness/gates.mjs [--so tipos,lint,testes,arquitetura,sobras]
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { verificarArquitetura } from './arquitetura.mjs'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ferramenta = (caminho) => path.join(raiz, 'harness/node_modules', caminho)
const relativo = (arquivo) => path.relative(raiz, path.resolve(raiz, arquivo))
const umaLinha = (texto) => String(texto).replace(/\u001b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').trim().slice(0, 200)

function node(args, cwd = raiz, env = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, args, { cwd, env: { ...process.env, ...env }, maxBuffer: 256 * 1024 * 1024 }, (erro, stdout, stderr) =>
      resolve({ codigo: erro ? (erro.code ?? 1) : 0, stdout, stderr }),
    )
  })
}

// Falha fechada: ferramenta que reprova sem apontar violação também é violação.
function conferir(regra, alvo, violacoes, { codigo, stdout, stderr }) {
  if (codigo !== 0 && violacoes.length === 0) {
    violacoes.push({ regra, arquivo: alvo, detalhe: `ferramenta falhou: ${umaLinha(stderr || stdout)}` })
  }
  return violacoes
}

async function tipos(projeto) {
  const r = await node(['node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false', '--skipLibCheck', 'false'], path.join(raiz, projeto))
  const violacoes = []
  for (const linha of r.stdout.split('\n')) {
    const achado = /^(\S.*?)\((\d+),\d+\): error (TS\d+): (.*)$/.exec(linha)
    // skipLibCheck esconderia também os .d.ts do projeto; aqui só os de node_modules ficam de fora.
    if (achado?.[1].includes('node_modules/')) r.codigo = 0
    else if (achado) {
      violacoes.push({
        regra: 'G1',
        arquivo: path.join(projeto, achado[1]),
        detalhe: `linha ${achado[2]}: ${achado[3]} ${umaLinha(achado[4])}`,
      })
    }
  }
  return conferir('G1', `${projeto}/tsconfig.json`, violacoes, r)
}

async function lint() {
  const r = await node([
    ferramenta('eslint/bin/eslint.js'),
    ...['--config', 'harness/eslint.config.mjs', '--max-warnings', '0', '--format', 'json', 'api', 'web'],
  ])
  let arquivos = []
  try {
    arquivos = JSON.parse(r.stdout)
  } catch {
    return conferir('G2', 'harness/eslint.config.mjs', [], { ...r, codigo: 1 })
  }
  const violacoes = arquivos.flatMap(({ filePath, messages }) =>
    messages.map((m) => ({
      regra: 'G2',
      arquivo: relativo(filePath),
      detalhe: `linha ${m.line ?? 0}: ${m.ruleId ?? 'erro'} ${umaLinha(m.message)}`,
    })),
  )
  return conferir('G2', 'harness/eslint.config.mjs', violacoes, r)
}

async function testes() {
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'gates-'))
  const saida = path.join(pasta, 'vitest.json')
  const reporter = path.join(raiz, 'harness/reporter-vitest.mjs')
  const r = await node(
    ['node_modules/vitest/vitest.mjs', 'run', '--allowOnly=false', `--reporter=${reporter}`],
    path.join(raiz, 'api'),
    { GATES_SAIDA: saida },
  )
  let falhas = []
  try {
    falhas = JSON.parse(readFileSync(saida, 'utf8'))
  } catch {
    r.codigo ||= 1
  }
  rmSync(pasta, { recursive: true, force: true })
  const violacoes = falhas.map(({ arquivo, detalhe }) => ({
    regra: 'G3',
    arquivo: arquivo ? relativo(arquivo) : 'api/vitest.config.mts',
    detalhe: umaLinha(detalhe),
  }))
  return conferir('G3', 'api/vitest.config.mts', violacoes, r)
}

const SOBRAS = {
  files: 'arquivo sem uso',
  exports: 'export sem uso',
  nsExports: 'export sem uso',
  types: 'tipo exportado sem uso',
  nsTypes: 'tipo exportado sem uso',
  enumMembers: 'membro de enum sem uso',
  namespaceMembers: 'membro de namespace sem uso',
  duplicates: 'export duplicado',
  dependencies: 'dependência sem uso',
  devDependencies: 'devDependency sem uso',
  optionalPeerDependencies: 'peer opcional não declarada',
  unlisted: 'dependência não declarada',
  unresolved: 'import que não resolve',
  binaries: 'binário não declarado',
}

async function sobras(projeto) {
  const r = await node([ferramenta('knip/bin/knip.js'), '--directory', projeto, '--reporter', 'json', '--no-progress'])
  let dados
  try {
    dados = JSON.parse(r.stdout)
  } catch {
    return conferir('G10', `${projeto}/knip.json`, [], { ...r, codigo: 1 })
  }
  const violacoes = dados.issues.flatMap(({ file, ...tiposDeSobra }) =>
    Object.entries(tiposDeSobra).flatMap(([tipo, itens]) =>
      (Array.isArray(itens) ? itens : []).map((item) => {
        const nome = [item].flat().map((i) => i.name).join(', ')
        const detalhe = tipo === 'files' ? SOBRAS.files : `${SOBRAS[tipo] ?? tipo}: ${nome}`
        return { regra: 'G10', arquivo: path.join(projeto, file), detalhe }
      }),
    ),
  )
  return conferir('G10', `${projeto}/knip.json`, violacoes, r)
}

const VERIFICACOES = {
  tipos: { regras: 'G1', rodar: async () => (await Promise.all(['api', 'web'].map(tipos))).flat() },
  lint: { regras: 'G2', rodar: lint },
  testes: { regras: 'G3', rodar: testes },
  arquitetura: { regras: 'G4-G9, P1-P5', rodar: async () => verificarArquitetura(raiz) },
  sobras: { regras: 'G10', rodar: async () => (await Promise.all(['api', 'web'].map(sobras))).flat() },
}

const posicao = process.argv.indexOf('--so')
const pedidas = posicao === -1 ? Object.keys(VERIFICACOES) : (process.argv[posicao + 1] ?? '').split(',')
const desconhecidas = pedidas.filter((p) => !(p in VERIFICACOES))
if (desconhecidas.length) {
  console.error(`Verificação desconhecida: "${desconhecidas.join(', ')}". Use: ${Object.keys(VERIFICACOES).join(', ')}`)
  process.exit(2)
}

const grupos = await Promise.all(
  pedidas.map(async (nome) => {
    const { regras, rodar } = VERIFICACOES[nome]
    try {
      return { nome, regras, violacoes: await rodar() }
    } catch (erro) {
      const regra = regras.split(/[-, ]/)[0]
      return { nome, regras, violacoes: [{ regra, arquivo: `harness (${nome})`, detalhe: `verificação quebrou: ${umaLinha(erro.stack)}` }] }
    }
  }),
)

for (const { nome, regras, violacoes } of grupos) {
  console.log(`${violacoes.length ? 'FALHOU' : 'ok    '}  ${nome} (${regras})${violacoes.length ? `: ${violacoes.length}` : ''}`)
}

const ordem = (v) => [v.regra[0], v.regra.slice(1).padStart(2, '0'), v.arquivo].join(' ')
const linhas = grupos
  .flatMap((g) => g.violacoes)
  .sort((a, b) => ordem(a).localeCompare(ordem(b)))
  .map((v) => `${v.regra} ${v.arquivo} ${v.detalhe}`)
const unicas = [...new Set(linhas)]

if (unicas.length === 0) {
  console.log('\nGates: tudo certo.')
} else {
  console.log(`\nViolações (${unicas.length}):`)
  console.log(unicas.join('\n'))
}
process.exitCode = unicas.length ? 1 : 0
