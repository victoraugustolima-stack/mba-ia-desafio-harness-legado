// Instala dependências (npm ci) e gera o Prisma Client, só quando o lockfile ou o schema mudou.
// Uso: node harness/instalar.mjs [--checar] [pacotes...]
// --checar: não instala nada; só lista os pacotes com instalação faltando ou velha.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const checar = args.includes('--checar')
const pedidos = args.filter((a) => a !== '--checar')
const pacotes = pedidos.length ? pedidos : ['harness', 'api', 'web']

function impressao(pacote) {
  const hash = createHash('sha256').update(`${process.platform}-${process.arch}-${process.version}`)
  hash.update(readFileSync(path.join(raiz, pacote, 'package-lock.json')))
  if (pacote === 'api') hash.update(readFileSync(path.join(raiz, 'api/prisma/schema.prisma')))
  return hash.digest('hex')
}

const carimbo = (pacote) => path.join(raiz, pacote, 'node_modules', '.balcao-instalado')
const emDia = (pacote) => existsSync(carimbo(pacote)) && readFileSync(carimbo(pacote), 'utf8') === impressao(pacote)

function rodar(pacote, comando, argumentos) {
  return new Promise((resolve, reject) => {
    const cwd = path.join(raiz, pacote)
    execFile(comando, argumentos, { cwd, maxBuffer: 64 * 1024 * 1024 }, (erro, stdout, stderr) => {
      if (!erro) return resolve()
      reject(new Error(`${comando} ${argumentos.join(' ')} falhou em ${pacote}/\n${stdout}${stderr}`))
    })
  })
}

async function instalar(pacote) {
  console.log(`Instalando dependências de ${pacote}/ ...`)
  await rodar(pacote, 'npm', ['ci', '--no-audit', '--no-fund'])
  if (pacote === 'api') await rodar(pacote, 'npx', ['prisma', 'generate'])
  writeFileSync(carimbo(pacote), impressao(pacote))
}

const velhos = pacotes.filter((p) => !emDia(p))
if (checar) {
  console.log(velhos.join(' '))
  process.exit(0)
}

const resultados = await Promise.allSettled(velhos.map(instalar))
const falhas = resultados.filter((r) => r.status === 'rejected')
for (const falha of falhas) console.error(falha.reason.message)
if (falhas.length) process.exit(1)
