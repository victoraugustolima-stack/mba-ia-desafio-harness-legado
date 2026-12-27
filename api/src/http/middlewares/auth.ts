import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { authConfig } from '../../config/auth'
import type { CurrentUser, Role } from '../../domain/user'

type RequestWithUser = Request & { user?: CurrentUser }

export function signToken(user: CurrentUser) {
  return jwt.sign({ sub: user.id, role: user.role }, authConfig.jwtSecret, { expiresIn: '8h' })
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
  }
  try {
    const payload = jwt.verify(header.slice(7), authConfig.jwtSecret) as { sub: string; role: Role }
    ;(req as RequestWithUser).user = { id: payload.sub, role: payload.role }
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
  }
}

// Só para rotas que passaram por requireAuth.
export function currentUser(req: Request): CurrentUser {
  const { user } = req as RequestWithUser
  if (!user) throw new Error('rota sem requireAuth')
  return user
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const { user } = req as RequestWithUser
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}
