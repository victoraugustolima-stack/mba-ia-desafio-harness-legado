import { serverConfig } from './config/server'
import { createApp } from './http/app'
import { attachmentRepository } from './repositories/attachment-repository'
import { healthRepository } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { statsRepository } from './repositories/stats-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'
import { SuggestionService } from './services/suggestion-service'
import { TicketService } from './services/ticket-service'

// Único lugar que liga repositórios a serviços e serviços ao HTTP.
const tickets = new TicketService(ticketRepository, replyRepository)
const app = createApp(
  {
    health: new HealthService(healthRepository),
    auth: new AuthService(userRepository),
    tickets,
    attachments: new AttachmentService(attachmentRepository, tickets, serverConfig.uploadDir),
    suggestions: new SuggestionService(tickets, userRepository),
    stats: new StatsService(statsRepository),
  },
  serverConfig.webOrigin,
)

app.listen(serverConfig.port, () => {
  console.log(`API rodando na porta ${serverConfig.port}`)
})
