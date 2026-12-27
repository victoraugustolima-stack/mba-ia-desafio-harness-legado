// Desfaz a reescrita de metadados que o npm faz no lockfile (ex.: "peer") em pacotes cuja versão não mudou.
// Uso: git show HEAD:<pasta>/package-lock.json | node harness/limpar-lock.mjs <pasta>
import { readFileSync, writeFileSync } from 'node:fs'

const arquivo = `${process.argv[2]}/package-lock.json`
const antes = JSON.parse(readFileSync(0, 'utf8')).packages
const lock = JSON.parse(readFileSync(arquivo, 'utf8'))

for (const [nome, pacote] of Object.entries(lock.packages)) {
  const original = antes[nome]
  if (nome && original && original.integrity === pacote.integrity && original.dev === pacote.dev) {
    lock.packages[nome] = original
  }
}
writeFileSync(arquivo, `${JSON.stringify(lock, null, 2)}\n`)
