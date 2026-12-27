// Reporter do Vitest para os gates: grava em $GATES_SAIDA uma lista [{ arquivo, detalhe }] com tudo que falhou.
// O reporter json do Vitest não traz rejeições não tratadas, e a falha ficaria sem o arquivo do teste.
import { writeFileSync } from 'node:fs'

const mensagem = (erro) => erro?.message ?? String(erro)
const doStack = (erro) => /((?:\/[^\s:()]+)+\.test\.ts)/.exec(erro?.stack ?? '')?.[1]

export default class ReporterDosGates {
  onTestRunEnd(modulos, naoTratados) {
    const falhas = naoTratados.map((erro) => ({
      arquivo: erro.VITEST_TEST_PATH ?? doStack(erro),
      detalhe: `erro não tratado: ${mensagem(erro)}`,
    }))
    for (const modulo of modulos) {
      const antes = falhas.length
      const anotar = (detalhe) => falhas.push({ arquivo: modulo.moduleId, detalhe })
      for (const erro of modulo.errors()) anotar(mensagem(erro))
      for (const suite of modulo.children.allSuites()) for (const erro of suite.errors()) anotar(`${suite.fullName}: ${mensagem(erro)}`)
      for (const teste of modulo.children.allTests('failed')) {
        anotar(`${teste.fullName}: ${mensagem(teste.result().errors?.[0])}`)
      }
      if (modulo.state() === 'failed' && falhas.length === antes) anotar('o arquivo de teste falhou')
    }
    writeFileSync(process.env.GATES_SAIDA, JSON.stringify(falhas))
  }
}
