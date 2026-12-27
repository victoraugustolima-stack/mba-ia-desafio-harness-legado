import type { TicketStats } from '../domain/stats'
import type { StatsRepository } from '../repositories/stats-repository'

export class StatsService {
  constructor(private stats: StatsRepository) {}

  async summary(): Promise<TicketStats> {
    const [statuses, categories, priorities] = await Promise.all([
      this.stats.countByStatus(),
      this.stats.countByCategory(),
      this.stats.countByPriority(),
    ])

    const byStatus: TicketStats['byStatus'] = { open: 0, in_progress: 0, resolved: 0 }
    for (const { key, total } of statuses) byStatus[key] = total

    const byCategory: TicketStats['byCategory'] = { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }
    for (const { key, total } of categories) byCategory[key || 'untriaged'] = total

    const byPriority: TicketStats['byPriority'] = { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }
    for (const { key, total } of priorities) byPriority[key || 'untriaged'] = total

    return { byStatus, byCategory, byPriority }
  }
}
