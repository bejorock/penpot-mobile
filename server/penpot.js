import transit from 'transit-js'
import { AppError, unauthorized } from './errors.js'
import { filePages, isId, ROOT_ID } from './catalog.js'

const TRANSIT = 'application/transit+json'
const API_LIMIT = 128 * 1024 * 1024
const IMAGE_LIMIT = 48 * 1024 * 1024
const PAGE_CACHE_LIMIT = 32
const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp'])
const writer = transit.writer('json')
const reader = transit.reader('json', { handlers: { uri: (uri) => uri } })

const keywords = (fields) => transit.map(Object.entries(fields).flatMap(([key, value]) => [transit.keyword(key), value]))
const readField = (value, key) => transit.isMap(value) ? value.get(transit.keyword(key)) : value?.[key]
const mediaType = (response) => response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()

function authCookie(response) {
  for (const cookie of response.headers.getSetCookie()) {
    const match = cookie.match(/^auth-token=([A-Za-z0-9._~+\/=%-]+)(?:;|$)/)
    if (match) return match[1]
  }
  return null
}

async function readBody(response, maxSize) {
  if (Number(response.headers.get('content-length')) > maxSize) {
    await response.body?.cancel()
    throw new AppError(502, 'Penpot returned a response that is too large for the viewer.')
  }
  if (!response.body) throw new AppError(502, 'Penpot returned an empty response.')
  const stream = response.body.getReader()
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await stream.read()
      if (done) return Buffer.concat(chunks, size)
      size += value.byteLength
      if (size > maxSize) {
        await stream.cancel()
        throw new AppError(502, 'Penpot returned a response that is too large for the viewer.')
      }
      chunks.push(value)
    }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError(502, 'The connection to Penpot was interrupted. Please try again.')
  } finally {
    stream.releaseLock()
  }
}

async function readData(response, maxSize = API_LIMIT) {
  const type = mediaType(response)
  if (type !== TRANSIT && type !== 'application/json') {
    await response.body?.cancel()
    throw new AppError(502, 'Penpot returned an unexpected response.')
  }
  const value = (await readBody(response, maxSize)).toString('utf8')
  try {
    return type === TRANSIT ? reader.read(value) : JSON.parse(value)
  } catch {
    throw new AppError(502, 'Penpot returned an unreadable response.')
  }
}

async function penpotError(response) {
  const data = await readData(response, 64 * 1024).catch(() => null)
  const code = readField(data, 'code')?.toString().replace(/^:/, '')
  if (code === 'wrong-credentials' || code === 'account-without-password') {
    return new AppError(401, 'That email and password could not sign in to Penpot.')
  }
  if (code === 'login-disabled') {
    return new AppError(403, 'Password sign-in is disabled on this Penpot server.')
  }
  if (response.status === 401 || code === 'authentication-required') return unauthorized()
  if (response.status === 403) return new AppError(403, 'You don’t have access to this item in Penpot.')
  if (response.status === 404) return new AppError(404, 'This item wasn’t found or isn’t shared with your Penpot account.')
  if (response.status === 429) return new AppError(429, 'Penpot is receiving too many requests. Try again shortly.')
  return new AppError(502, 'Penpot couldn’t complete this request. Please try again.')
}

function toProfile(profile) {
  if (!isId(profile?.id) || profile.id === ROOT_ID) throw unauthorized()
  return { id: profile.id, name: profile.fullname || profile.email || 'Penpot user' }
}

export class PenpotClient {
  #origin
  #storageOrigin
  #fetch
  #pageLists = new WeakMap()

  constructor({ origin, storageOrigin, fetchImpl = fetch }) {
    this.#origin = origin
    this.#storageOrigin = storageOrigin
    this.#fetch = fetchImpl
  }

  get origin() {
    return this.#origin
  }

  async #request(url, { session, accept = 'application/json', contentType, body, timeout = 45_000, signal, etag } = {}) {
    const headers = { Accept: accept }
    if (url.origin === this.#origin) {
      headers['X-Client'] = 'penpot-boardview/0.1'
      if (session?.token) headers.Cookie = 'auth-token=' + session.token
      if (etag) headers['If-None-Match'] = etag
    }
    if (contentType) headers['Content-Type'] = contentType
    const deadline = AbortSignal.timeout(timeout)
    let response
    try {
      response = await this.#fetch(url, {
        method: body === undefined ? 'GET' : 'POST', headers, body,
        redirect: 'manual', signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      })
    } catch (error) {
      const message = error.name === 'TimeoutError' ? 'Penpot took too long to respond.' : 'Couldn’t reach Penpot. Check your connection and try again.'
      throw new AppError(502, message)
    }
    if (session && url.origin === this.#origin) {
      const token = authCookie(response)
      if (token) session.token = token
    }
    return response
  }

  async #rpc(method, { query, input, session, signal, etag } = {}) {
    const url = new URL('/api/main/methods/' + method, this.#origin)
    if (query) url.search = new URLSearchParams(query).toString()
    const response = await this.#request(url, {
      session, signal, etag, body: input === undefined ? undefined : JSON.stringify(input),
      contentType: input === undefined ? undefined : 'application/json',
    })
    if (!response.ok && !(etag && response.status === 304)) throw await penpotError(response)
    return response
  }

  async login({ email, password }) {
    const response = await this.#rpc('login-with-password', { input: { email, password } })
    const profile = toProfile(await readData(response, 128 * 1024))
    const token = authCookie(response)
    if (!token) throw new AppError(502, 'Penpot signed in but didn’t return a session.')
    return { token, profile }
  }

  async profile(session) {
    return toProfile(await readData(await this.#rpc('get-profile', { session }), 128 * 1024))
  }

  async logout(session) {
    const response = await this.#rpc('logout', { input: { profileId: session.profile.id }, session })
    await response.body?.cancel()
  }

  async teams(session) {
    return readData(await this.#rpc('get-teams', { session }))
  }

  async projects(session, teamId) {
    return readData(await this.#rpc('get-projects', { query: { 'team-id': teamId }, session }))
  }

  async project(session, id) {
    return readData(await this.#rpc('get-project', { query: { id }, session }))
  }

  async files(session, projectId) {
    return readData(await this.#rpc('get-project-files', { query: { 'project-id': projectId }, session }))
  }

  async filePages(session, id, signal) {
    const cached = this.#pageLists.get(session)?.get(id)
    const response = await this.#rpc('get-file', { query: { id }, session, signal, etag: cached?.etag })
    // Penpot checks current permissions and revision before returning 304.
    if (response.status === 304) return cached.pages
    const pages = filePages(await readData(response))
    const etag = response.headers.get('etag')
    let cache = this.#pageLists.get(session)
    cache?.delete(id)
    if (etag) {
      if (!cache) {
        cache = new Map()
        this.#pageLists.set(session, cache)
      }
      cache.set(id, { etag, pages })
      if (cache.size > PAGE_CACHE_LIMIT) cache.delete(cache.keys().next().value)
    }
    return pages
  }

  async page(session, fileId, pageId, objectId) {
    const query = { 'file-id': fileId, 'page-id': pageId }
    if (objectId) query['object-id'] = objectId
    const page = await readData(await this.#rpc('get-page', { query, session }))
    if (page?.id !== pageId) throw new AppError(404, 'This Penpot page wasn’t found.')
    return page
  }

  async thumbnails(session, fileId) {
    return readData(await this.#rpc('get-file-object-thumbnails', { query: { 'file-id': fileId, tag: 'frame' }, session }))
  }

  async exportBoard(session, { fileId, pageId, boardId, scale }) {
    const body = writer.write(keywords({
      cmd: transit.keyword('export-shapes'),
      'profile-id': transit.uuid(session.profile.id),
      exports: [keywords({
        'file-id': transit.uuid(fileId), 'page-id': transit.uuid(pageId), 'object-id': transit.uuid(boardId),
        type: transit.keyword('png'), name: 'board', suffix: '', scale,
      })],
      wait: true,
    }))
    const response = await this.#request(new URL('/api/export', this.#origin), {
      session, accept: TRANSIT, contentType: TRANSIT, body, timeout: 60_000,
    })
    if (!response.ok) {
      const error = await penpotError(response)
      if (error.status !== 502) throw error
      throw new AppError(502, 'Penpot couldn’t render this board. Please try again.')
    }
    const uri = readField(await readData(response, 128 * 1024), 'uri')
    let assetUrl
    try {
      assetUrl = new URL(transit.isURI(uri) ? uri.rep : uri, this.#origin)
    } catch {
      throw new AppError(502, 'Penpot returned an invalid board image address.')
    }
    const id = assetUrl.pathname.split('/').at(-1)
    if (assetUrl.origin !== this.#origin || assetUrl.pathname !== '/assets/by-id/' + id || !isId(id) ||
      assetUrl.username || assetUrl.password) {
      throw new AppError(502, 'Penpot returned an invalid board image address.')
    }
    return this.image(session, id)
  }

  async image(session, id) {
    if (!isId(id)) throw new AppError(502, 'Penpot returned an invalid asset ID.')
    const url = new URL('/assets/by-id/' + id, this.#origin)
    const options = { accept: 'image/png,image/webp,image/jpeg', timeout: 30_000 }
    let response = await this.#request(url, { ...options, session })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      await response.body?.cancel()
      let redirected
      try {
        redirected = location && new URL(location, url)
      } catch {
        throw new AppError(502, 'Penpot returned an invalid asset redirect.')
      }
      if (!redirected || !this.#storageOrigin || redirected.origin !== this.#storageOrigin ||
        redirected.username || redirected.password) {
        throw new AppError(502, 'Penpot redirected the image to unconfigured asset storage.')
      }
      // Signed asset URLs require no Penpot cookies. Do not follow further redirects.
      response = await this.#request(redirected, options)
    }
    if (!response.ok) throw await penpotError(response)
    const type = mediaType(response)
    if (!imageTypes.has(type)) {
      await response.body?.cancel()
      throw new AppError(502, 'Penpot didn’t return a supported image.')
    }
    return { type, body: await readBody(response, IMAGE_LIMIT) }
  }
}
