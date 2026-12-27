import { PrismaClient } from '@prisma/client'
import { databaseConfig } from '../config/database'

export const prisma = new PrismaClient({
  datasources: { db: { url: databaseConfig.url } },
  log: databaseConfig.verbose ? ['warn', 'error'] : ['error'],
})
