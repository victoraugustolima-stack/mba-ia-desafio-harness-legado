import { describe, expect, it } from 'vitest'
import { AppError } from '../domain/errors'
import type { CurrentUser } from '../domain/user'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService } from './attachment-service'
import type { TicketService } from './ticket-service'

const ticket = { id: 't1', customerId: 'c1' }

const fakeTickets = {
  getById: async (user: CurrentUser, id: string) => {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new AppError('not_found', 'Chamado não encontrado')
    }
    return ticket
  },
} as unknown as TicketService

const fakeAttachments: AttachmentRepository = {
  create: async (data) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

function file(mimetype: string, size: number) {
  return { mimetype, size, originalname: 'arquivo', buffer: Buffer.from('') }
}

describe('AttachmentService', () => {
  // Nenhum destes casos chega a gravar.
  const service = new AttachmentService(fakeAttachments, fakeTickets, 'nao-usada')
  const owner: CurrentUser = { id: 'c1', role: 'customer' }

  it('exige arquivo', async () => {
    await expect(service.upload(owner, 't1', undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    const upload = service.upload(owner, 't1', file('text/plain', 5 * 1024 * 1024 + 1))
    await expect(upload).rejects.toMatchObject({ code: 'file_too_large' })
  })

  it('recusa tipo não suportado', async () => {
    await expect(service.upload(owner, 't1', file('image/gif', 10))).rejects.toMatchObject({ code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    const intruder: CurrentUser = { id: 'c2', role: 'customer' }
    await expect(service.upload(intruder, 't1', undefined)).rejects.toMatchObject({ code: 'not_found' })
  })
})
