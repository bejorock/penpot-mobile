import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createApi } from './api.js'
import { createSessionStore } from './session-store.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = fileURLToPath(new URL('../dist/', import.meta.url))

export async function createViewerServer({ penpot, secure = false, trustProxy = 0, dev = false, onUnexpectedError }) {
  const app = express()
  const server = createServer(app)
  app.disable('x-powered-by')
  app.set('trust proxy', trustProxy)
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    })
    if (!dev) {
      res.set('Content-Security-Policy', "default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
    }
    next()
  })
  const sessions = createSessionStore({ secure })
  app.use('/api', createApi({ penpot, sessions, onUnexpectedError }))

  if (dev) {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({ root, server: { middlewareMode: true, hmr: { server } } })
    app.use(vite.middlewares)
    server.on('close', () => { void vite.close() })
  } else {
    app.use(express.static(dist, {
      index: false,
      setHeaders(res, path) {
        res.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
      },
    }))
    app.get(/^(?!.*\.[^/]+$).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist })
    })
  }
  return server
}
