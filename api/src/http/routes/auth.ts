import { Router } from 'express'
import { AppError } from '../../domain/errors'
import { AuthService, loginSchema, registerSchema } from '../../services/auth-service'
import { asyncHandler } from '../errors'
import { currentUser, requireAuth, signToken } from '../middlewares/auth'

export function authRoutes(auth: AuthService) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const parsed = registerSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppError('validation_error', parsed.error.issues[0].message)
      }
      res.status(201).json(await auth.register(parsed.data))
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppError('validation_error', parsed.error.issues[0].message)
      }
      const user = await auth.login(parsed.data)
      res.json({ token: signToken(user), user })
    }),
  )

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json(await auth.getProfile(currentUser(req).id))
    }),
  )

  return router
}
