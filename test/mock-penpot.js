import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import express from 'express'
import transit from 'transit-js'
import { ROOT_ID } from '../server/catalog.js'

const id = (number) => 'a21b9000-63bf-4f6b-8b22-' + String(number).padStart(12, '0')
const [profileId, teamId, projectId, otherProjectId, fileId, pageId, emptyPageId, desktopId, mobileId,
  componentId, copyId, nestedId, hiddenId, componentKey, desktopAsset, mobileAsset, componentAsset] =
  Array.from({ length: 17 }, (_, index) => id(index + 1))
export const demo = Object.freeze({
  email: 'viewer@example.test', password: 'boardview-demo', profileId, projectId, fileId, pageId, emptyPageId,
  desktopId, mobileId, componentId, hiddenId,
})

const frame = (id, name, width, height, extra = {}) => ({ id, name, width, height, type: 'frame', frameId: ROOT_ID, ...extra })
const component = { type: 'group', componentId: componentKey, componentFile: fileId }
const objects = Object.fromEntries([
  { id: ROOT_ID, shapes: [desktopId, mobileId, copyId, componentId, hiddenId] },
  frame(desktopId, '01 · Overview', 1440, 900, { shapes: [nestedId] }),
  frame(mobileId, '02 · Mobile overview', 390, 844),
  frame(componentId, 'Project card', 440, 240, { ...component, mainInstance: true }),
  frame(copyId, 'Project card', 440, 240, component),
  frame(nestedId, 'Nested sidebar', 230, 900, { frameId: desktopId, parentId: desktopId }),
  frame(hiddenId, 'Hidden draft', 1440, 900, { hideInViewer: true }),
].map((shape) => [shape.id, shape]))
const page = { id: pageId, name: 'Project workspace', objects }
const empty = { id: emptyPageId, name: 'Notes and ideas', objects: { [ROOT_ID]: { id: ROOT_ID, shapes: [] } } }
const projects = [{ id: projectId, name: 'Fieldwork', count: 1 }, { id: otherProjectId, name: 'Design system', count: 0 }]
const files = [{ id: fileId, name: 'App designs' }]
const boards = { [desktopId]: desktopAsset, [mobileId]: mobileAsset, [componentId]: componentAsset, [copyId]: componentAsset }
const imageNames = { [desktopAsset]: 'desktop', [mobileAsset]: 'mobile', [componentAsset]: 'component' }
const imageFiles = Object.fromEntries(await Promise.all(Object.entries(imageNames).map(async ([id, name]) =>
  [id, await readFile(new URL('fixtures/' + name + '.png', import.meta.url))])))
const transitType = 'application/transit+json'
const writer = transit.writer('json')
const reader = transit.reader('json')
const field = (value, key) => value.get(transit.keyword(key))
const str = (value) => value?.toString()

export function createMockPenpot() {
  const app = express()
  const sessions = new Set()
  const renders = []
  const fileRequests = []
  const file = { name: page.name, revision: 1, available: true }
  const profile = { id: profileId, email: demo.email, fullname: 'Demo viewer' }
  app.use(express.json({ limit: '8kb' }))
  app.post('/api/main/methods/login-with-password', (req, res) => {
    if (req.body?.email !== demo.email || req.body?.password !== demo.password) {
      return res.status(400).json({ code: 'wrong-credentials' })
    }
    const token = randomUUID()
    sessions.add(token)
    res.cookie('auth-token', token, { httpOnly: true }).json(profile)
  })
  app.use((req, res, next) => {
    const token = req.headers.cookie?.match(/(?:^|;\s*)auth-token=([^;]+)/)?.[1]
    if (!sessions.has(token)) return res.status(401).json({ code: 'authentication-required' })
    if (req.get('x-client') !== 'penpot-boardview/0.1') return res.status(400).json({ code: 'missing-client' })
    req.mockToken = token
    next()
  })
  app.post('/api/main/methods/logout', (req, res) => {
    if (req.body?.profileId !== profileId) return res.status(400).end()
    sessions.delete(req.mockToken)
    res.status(204).end()
  })
  app.get('/api/main/methods/:method', (req, res) => {
    const query = req.query
    const notFound = () => res.status(404).json({ code: 'object-not-found' })
    switch (req.params.method) {
      case 'get-profile': return res.json(profile)
      case 'get-teams': return res.json([{ id: teamId, name: 'Demo studio' }])
      case 'get-projects': return query['team-id'] === teamId ? res.json(projects) : notFound()
      case 'get-project': {
        const project = projects.find((project) => project.id === query.id)
        return project ? res.json(project) : notFound()
      }
      case 'get-project-files': return query['project-id'] === projectId ? res.json(files) :
        query['project-id'] === otherProjectId ? res.json([]) : notFound()
      case 'get-file': {
        fileRequests.push(req.get('if-none-match'))
        if (query.id !== fileId || !file.available) return notFound()
        res.set('ETag', '"file-' + file.revision + '"')
        return res.json({ id: fileId, data: { pages: [pageId, emptyPageId], pagesIndex: {
          [pageId]: { ...page, name: file.name }, [emptyPageId]: empty,
        } } })
      }
      case 'get-page': {
        if (query['file-id'] !== fileId) return notFound()
        if (query['page-id'] === emptyPageId) return res.json(empty)
        if (query['page-id'] !== pageId) return notFound()
        const objectId = query['object-id']
        if (!objectId) return res.json(page)
        const object = objects[objectId]
        return object ? res.json({ ...page, objects: { [objectId]: object } }) : notFound()
      }
      case 'get-file-object-thumbnails': return query['file-id'] === fileId && query.tag === 'frame' ? res.json({
        [fileId + '/' + pageId + '/' + desktopId + '/frame']: desktopAsset,
        [fileId + '/' + pageId + '/' + mobileId + '/frame']: mobileAsset,
      }) : notFound()
      default: return notFound()
    }
  })
  app.post('/api/export', express.text({ type: transitType, limit: '8kb' }), (req, res) => {
    try {
      const request = reader.read(req.body)
      const [entry] = field(request, 'exports')
      const boardId = str(field(entry, 'object-id'))
      const scale = field(entry, 'scale')
      const asset = boards[boardId]
      if (str(field(request, 'cmd')) !== ':export-shapes' || !transit.isUUID(field(request, 'profile-id')) ||
        str(field(request, 'profile-id')) !== profileId || field(request, 'wait') !== true ||
        !transit.isUUID(field(entry, 'file-id')) || str(field(entry, 'file-id')) !== fileId ||
        !transit.isUUID(field(entry, 'page-id')) || str(field(entry, 'page-id')) !== pageId ||
        !transit.isUUID(field(entry, 'object-id')) || str(field(entry, 'type')) !== ':png' || !asset ||
        !Number.isFinite(scale) || scale <= 0 || scale > 2) throw new Error('Invalid export request')
      renders.push({ boardId, scale })
      const uri = 'http://' + req.get('host') + '/assets/by-id/' + asset
      const payload = transit.map([transit.keyword('uri'), transit.tagged('uri', uri)])
      return res.type(transitType).send(writer.write(payload))
    } catch {
      return res.status(400).json({ code: 'invalid-export' })
    }
  })
  app.get('/assets/by-id/:id', (req, res) => {
    const image = imageFiles[req.params.id]
    return image ? res.type('png').send(image) : res.status(404).end()
  })
  return { server: createServer(app), sessions, renders, file, fileRequests }
}

export async function listenLocal(server, port = 0) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  return 'http://127.0.0.1:' + server.address().port
}
