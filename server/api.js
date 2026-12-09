import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { AppError, unauthorized } from './errors.js'
import { parseBoardLink } from './board-link.js'
import { boardInfo, boardKind, exportScale, isId, label, mapConcurrent, pageBoards, thumbnailId } from './catalog.js'

const pagePath = '/files/:fileId/pages/:pageId'
const boardPath = pagePath + '/boards/:boardId'
const lookupId = (request, field) => {
  const value = request.params[field]
  if (!isId(value)) throw new AppError(400, 'This Penpot link is not valid.')
  return value.toLowerCase()
}

function isForeign(request) {
  if (['cross-site', 'same-site'].includes(request.get('sec-fetch-site'))) return true
  const origin = request.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host.toLowerCase() !== request.get('host')?.toLowerCase()
  } catch {
    return true
  }
}

function limiter(limit, windowMs, message) {
  return rateLimit({ limit, windowMs, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, message)),
  })
}

const sendImage = (response, { type, body }) => {
  response.type(type).end(body)
}

export function createApi({ penpot, sessions, onUnexpectedError = console.error }) {
  const api = express.Router()
  api.use((request, response, next) => {
    response.set('Cache-Control', 'private, no-store')
    if (isForeign(request)) throw new AppError(403, 'This request must come from the viewer.')
    next()
  })

  const loginLimit = limiter(12, 15 * 60_000, 'Too many sign-in attempts. Try again in a few minutes.')
  api.post('/session', loginLimit, express.json({ limit: '4kb' }), async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : ''
    const password = req.body?.password
    if (!email || email.length > 320 || typeof password !== 'string' || !password || password.length > 500) {
      throw new AppError(400, 'Enter your Penpot email and password.')
    }
    const account = await penpot.login({ email, password })
    sessions.start(req, res, account)
    res.json(account.profile)
  })

  api.delete('/session', async (req, res) => {
    const session = sessions.get(req)
    sessions.clear(req, res)
    if (session) {
      // An unavailable upstream must not keep the browser signed in to this app.
      await penpot.logout(session).catch(() => {})
    }
    res.status(204).end()
  })

  api.use((req, _res, next) => {
    req.penpotSession = sessions.get(req)
    if (!req.penpotSession) throw unauthorized()
    next()
  })

  api.get('/session', async (req, res) => {
    res.json(await penpot.profile(req.penpotSession))
  })

  api.post('/board-links/resolve', express.json({ limit: '8kb' }), (req, res) => {
    res.json(parseBoardLink(req.body?.url, penpot.origin))
  })

  api.get('/projects', async (req, res) => {
    const session = req.penpotSession
    const teams = await penpot.teams(session)
    const groups = await mapConcurrent(teams, 4, async (team) => {
      const projects = await penpot.projects(session, team.id)
      return {
        ...label(team, 'Untitled team'),
        projects: projects.filter((project) => !project.deletedAt).map((project) => ({
          ...label(project, project.isDefault ? 'Drafts' : 'Untitled project'),
          fileCount: Number.isFinite(project.count) ? project.count : null,
        })),
      }
    })
    res.json(groups.filter((group) => group.projects.length))
  })

  async function projectFiles(session, id) {
    const [project, files] = await Promise.all([penpot.project(session, id), penpot.files(session, id)])
    return { project: label(project, 'Untitled project'), files: files.map((file) => label(file, 'Untitled file')) }
  }

  let activePageLists = 0
  async function loadPageList(session, fileId, signal) {
    signal.throwIfAborted()
    if (activePageLists >= 6) throw new AppError(503, 'The viewer is busy loading pages. Try again shortly.')
    activePageLists++
    try {
      return await penpot.filePages(session, fileId, signal)
    } finally {
      activePageLists--
    }
  }

  function pageListRoute(load) {
    return async (req, res) => {
      const controller = new AbortController()
      const cancel = () => { if (!res.writableFinished) controller.abort() }
      res.once('close', cancel)
      try {
        const data = await load(req, controller.signal)
        if (!controller.signal.aborted) res.json(data)
      } catch (error) {
        if (!controller.signal.aborted) throw error
      } finally {
        res.off('close', cancel)
      }
    }
  }

  api.get('/projects/:projectId/files', async (req, res) => {
    res.json(await projectFiles(req.penpotSession, lookupId(req, 'projectId')))
  })

  api.get('/files/:fileId/pages', pageListRoute((req, signal) =>
    loadPageList(req.penpotSession, lookupId(req, 'fileId'), signal)))

  // Keep clients with a previously installed app shell working until they reload.
  api.get('/projects/:projectId/pages', pageListRoute(async (req, signal) => {
    const session = req.penpotSession
    const { project, files } = await projectFiles(session, lookupId(req, 'projectId'))
    const groups = await mapConcurrent(files, 2, async (file) => {
      try {
        return { ...file, pages: await loadPageList(session, file.id, signal) }
      } catch (error) {
        if (error instanceof AppError && error.status !== 401 && error.status !== 429) {
          return { ...file, pages: [], unavailable: true }
        }
        throw error
      }
    })
    return { project, files: groups }
  }))

  api.get(pagePath + '/boards', async (req, res) => {
    const session = req.penpotSession
    const fileId = lookupId(req, 'fileId')
    const pageId = lookupId(req, 'pageId')
    const [page, thumbnails] = await Promise.all([
      penpot.page(session, fileId, pageId),
      penpot.thumbnails(session, fileId).catch(() => null),
    ])
    res.json({
      page: label(page, 'Untitled page'),
      boards: pageBoards(page).map((board) => ({ ...board, hasThumbnail: !!thumbnailId(thumbnails, fileId, pageId, board.id) })),
    })
  })

  api.get(boardPath + '/thumbnail', async (req, res) => {
    const session = req.penpotSession
    const fileId = lookupId(req, 'fileId')
    const pageId = lookupId(req, 'pageId')
    const boardId = lookupId(req, 'boardId')
    const id = thumbnailId(await penpot.thumbnails(session, fileId), fileId, pageId, boardId)
    if (!id) throw new AppError(404, 'This board has no thumbnail yet.')
    sendImage(res, await penpot.image(session, id))
  })

  const renderLimit = limiter(45, 60_000, 'Too many board previews at once. Try again shortly.')
  let activeRenders = 0
  api.get(boardPath + '/image', renderLimit, async (req, res) => {
    const session = req.penpotSession
    const fileId = lookupId(req, 'fileId')
    const pageId = lookupId(req, 'pageId')
    const boardId = lookupId(req, 'boardId')
    if (activeRenders >= 6) throw new AppError(503, 'The board renderer is busy. Try again shortly.')
    activeRenders++
    try {
      const page = await penpot.page(session, fileId, pageId, boardId)
      const shape = page.objects?.[boardId]
      const kind = boardKind(shape)
      if (!kind) throw new AppError(404, 'This board or component isn’t available in the viewer.')
      sendImage(res, await penpot.exportBoard(session, { fileId, pageId, boardId, scale: exportScale(boardInfo(shape, kind)) }))
    } finally {
      activeRenders--
    }
  })

  api.use((_request, _response, next) => next(new AppError(404, 'This viewer endpoint doesn’t exist.')))
  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.type === 'entity.parse.failed') error = new AppError(400, 'The request could not be read.')
    if (error.type === 'entity.too.large') error = new AppError(413, 'The request is too large.')
    if (!(error instanceof AppError)) {
      onUnexpectedError('Unexpected viewer API error', error.name)
      error = new AppError(502, 'The viewer couldn’t read Penpot’s response. Please try again.')
    }
    if (error.status === 401 && req.penpotSession) sessions.clear(req, res)
    res.status(error.status).json({ message: error.message })
  })
  return api
}
