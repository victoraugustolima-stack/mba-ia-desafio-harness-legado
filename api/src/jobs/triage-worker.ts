import { workerConfig } from '../config/worker'
import { classifyTicket } from '../integrations/ai-client'
import { ticketRepository } from '../repositories/ticket-repository'

const BATCH_SIZE = 10

async function runOnce() {
  const tickets = await ticketRepository.listPendingTriage(BATCH_SIZE)

  for (const ticket of tickets) {
    try {
      const { category, priority } = await classifyTicket(ticket)
      await ticketRepository.update(ticket.id, { category, priority, triageStatus: 'done' })
      console.log(`chamado ${ticket.id} triado: ${category}/${priority}`)
    } catch (err) {
      console.log(`falha na triagem do chamado ${ticket.id}: ${(err as Error).message}`)
      await ticketRepository.update(ticket.id, { triageStatus: 'failed' })
    }
  }
}

async function loop() {
  try {
    await runOnce()
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, workerConfig.intervalMs)
}

console.log(`worker de triagem rodando a cada ${workerConfig.intervalMs}ms`)
loop()
