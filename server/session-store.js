import { randomBytes } from 'node:crypto'
import { AppError } from './errors.js'

export const COOKIE_NAME = 'boardview_session'
const MAX_AGE = 12 * 60 * 60 * 1000

export function createSessionStore({ secure, now = Date.now, maxSessions = 1000 } = {}) {
  const sessions = new Map()
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/' }

  function sessionId(req) {
    const match = req.headers.cookie?.match(/(?:^|;\s*)boardview_session=([a-f0-9]{64})(?:;|$)/)
    return match?.[1]
  }

  return {
    get(req) {
      const id = sessionId(req)
      const session = sessions.get(id)
      if (session && session.expiresAt > now()) return session
      sessions.delete(id)
      return null
    },
    start(req, res, account) {
      const time = now()
      sessions.delete(sessionId(req))
      for (const [id, session] of sessions) {
        if (session.expiresAt <= time) sessions.delete(id)
      }
      if (sessions.size >= maxSessions) throw new AppError(503, 'The viewer is busy. Try again shortly.')
      const id = randomBytes(32).toString('hex')
      sessions.set(id, { ...account, expiresAt: time + MAX_AGE })
      res.cookie(COOKIE_NAME, id, { ...cookieOptions, maxAge: MAX_AGE })
    },
    clear(req, res) {
      sessions.delete(sessionId(req))
      res.clearCookie(COOKIE_NAME, cookieOptions)
    },
  }
}
