import { z } from 'zod'

// Endereços e pastas são de cada cópia do projeto: sem valor padrão, para uma cópia nunca usar os de outra.
const schema = z.object({
  PORT: z.coerce.number().int().positive(),
  WEB_ORIGIN: z.string().min(1),
  UPLOAD_DIR: z.string().min(1),
})

const env = schema.parse(process.env)

export const serverConfig = {
  port: env.PORT,
  webOrigin: env.WEB_ORIGIN,
  uploadDir: env.UPLOAD_DIR,
}
