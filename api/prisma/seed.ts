import { Prisma, PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

// Idempotente: a subida roda a seed toda vez. As contas voltam ao estado conhecido;
// os chamados têm id fixo e, se já existem, ficam como o usuário deixou.
async function semearConta(name: string, email: string, password: string, role: Role) {
  const dados = { name, role, passwordHash: await bcrypt.hash(password, 10) }
  return prisma.user.upsert({ where: { email }, create: { email, ...dados }, update: dados })
}

async function semearChamado(id: string, dados: Omit<Prisma.TicketUncheckedCreateInput, 'id'>) {
  await prisma.ticket.upsert({ where: { id }, create: { id, ...dados }, update: {} })
}

async function main() {
  const admin = await semearConta('Admin', 'admin@balcao.dev', 'Admin@123', 'admin')
  const agent = await semearConta('Ana Atendente', 'agente@balcao.dev', 'Agente@123', 'agent')
  const customer = await semearConta('Carlos Cliente', 'cliente@balcao.dev', 'Cliente@123', 'customer')

  await semearChamado('5eed0000-0000-4000-8000-000000000001', {
    title: 'Não consigo emitir a segunda via do boleto',
    description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
    customerId: customer.id,
  })

  await semearChamado('5eed0000-0000-4000-8000-000000000002', {
    title: 'Erro ao salvar o perfil',
    description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
    status: 'in_progress',
    category: 'technical',
    priority: 'medium',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
    },
  })

  await semearChamado('5eed0000-0000-4000-8000-000000000003', {
    title: 'Dúvida sobre troca de senha',
    description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
    status: 'resolved',
    category: 'account',
    priority: 'low',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [
        { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
        { authorId: customer.id, body: 'Obrigado!' },
      ],
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
