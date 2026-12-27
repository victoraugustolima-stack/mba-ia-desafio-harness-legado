import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

const env = schema.parse(process.env)

export const databaseConfig = {
  url: env.DATABASE_URL,
  verbose: env.NODE_ENV === 'development',
}
