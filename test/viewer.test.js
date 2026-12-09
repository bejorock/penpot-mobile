import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createViewerServer } from '../server/app.js'
import { ROOT_ID, exportScale, pageBoards } from '../server/catalog.js'
import { PenpotClient } from '../server/penpot.js'
import { createSessionStore } from '../server/session-store.js'
import { createMockPenpot, demo, listenLocal } from './mock-penpot.js'

const { email, password, profileId, projectId, fileId, pageId, emptyPageId, desktopId, mobileId, componentId, hiddenId } = demo
const filePagesPath = '/files/' + fileId + '/pages'
const boardPath = filePagesPath + '/' + pageId + '/boards'
const upstream = createMockPenpot()
let upstreamOrigin
let upstreamRequests = 0
let viewer
let url

before(async () => {
  upstreamOrigin = await listenLocal(upstream.server)
  const penpot = new PenpotClient({ origin: upstreamOrigin, fetchImpl: (...args) => {
    upstreamRequests++
    return fetch(...args)
  } })
  viewer = await createViewerServer({ penpot, secure: true })
  url = await listenLocal(viewer)
})
after(async () => {
  await Promise.all([viewer, upstream.server].filter(Boolean).map((server) => new Promise((resolve) => server.close(resolve))))
})

function call(path, { cookie, data, method, origin } = {}) {
  return fetch(url + '/api' + path, {
    method: method || (data ? 'POST' : 'GET'),
    headers: { ...cookie && { Cookie: cookie }, ...data && { 'Content-Type': 'application/json' }, ...origin && { Origin: origin } },
    body: data ? JSON.stringify(data) : undefined,
  })
}

async function signIn() {
  const response = await call('/session', { data: { email, password } })
  assert.equal(response.status, 200)
  const content = await response.json()
  assert.deepEqual(content, { id: profileId, name: 'Demo viewer' })
  const cookie = response.headers.get('set-cookie')
  assert.match(cookie, /^boardview_session=[0-9a-f]{64};/)
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=Strict/)
  assert.match(cookie, /Secure/)
  assert.doesNotMatch(cookie, /auth-token/)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return cookie.split(';', 1)[0]
}

test('sign-in protects private routes and reports bad credentials without storing a session', async () => {
  let response = await call('/projects')
  assert.equal(response.status, 401)
  await response.json()
  response = await call('/session', { data: { email, password: 'wrong' } })
  assert.equal(response.status, 401)
  assert.match((await response.json()).message, /could not sign in/)
  assert.equal(response.headers.get('set-cookie'), null)
  response = await call('/session', { data: { email, password }, origin: 'https://another-app.example.test' })
  assert.equal(response.status, 403)
  assert.equal(response.headers.get('set-cookie'), null)
  await response.json()
})

test('a signed-in user can browse their projects, files, pages and viewable boards', async () => {
  const cookie = await signIn()
  const request = (path) => call(path, { cookie })
  const profile = await request('/session')
  assert.equal((await profile.json()).name, 'Demo viewer')
  const projects = await request('/projects')
  assert.equal(projects.status, 200)
  assert.equal((await projects.json())[0].projects[0].name, 'Fieldwork')
  const fileRequestCount = upstream.fileRequests.length
  const files = await request('/projects/' + projectId + '/files')
  assert.equal(files.status, 200)
  assert.deepEqual(await files.json(), { project: { id: projectId, name: 'Fieldwork' }, files: [{ id: fileId, name: 'App designs' }] })
  assert.equal(upstream.fileRequests.length, fileRequestCount, 'opening the project must not load full design files')
  const pages = await request(filePagesPath)
  assert.equal(pages.status, 200)
  assert.equal(pages.headers.get('cache-control'), 'private, no-store')
  const expectedPages = [{ id: pageId, name: 'Project workspace' }, { id: emptyPageId, name: 'Notes and ideas' }]
  assert.deepEqual(await pages.json(), expectedPages)
  const legacy = await request('/projects/' + projectId + '/pages')
  assert.equal(legacy.status, 200)
  assert.deepEqual(await legacy.json(), { project: { id: projectId, name: 'Fieldwork' }, files: [
    { id: fileId, name: 'App designs', pages: expectedPages },
  ] })
  const gallery = await request(boardPath)
  assert.equal(gallery.status, 200)
  const content = await gallery.json()
  assert.equal(content.page.name, 'Project workspace')
  assert.deepEqual(content.boards.map(({ id, kind, hasThumbnail }) => [id, kind, hasThumbnail]), [
    [desktopId, 'screen', true], [mobileId, 'screen', true], [componentId, 'component', false],
  ])
  assert.deepEqual(Object.keys(content.boards[0]).sort(), ['hasThumbnail', 'height', 'id', 'kind', 'name', 'width'])
  const empty = await request('/files/' + fileId + '/pages/' + emptyPageId + '/boards')
  assert.deepEqual((await empty.json()).boards, [])
})

test('board links resolve only for signed-in users and never fetch the pasted URL', async () => {
  const endpoint = '/board-links/resolve'
  const fragment = new URLSearchParams({ 'file-id': fileId, 'page-id': pageId, 'board-id': desktopId })
  const workspace = upstreamOrigin + '/#/workspace?'
  const link = workspace + fragment
  const signInRequired = await call(endpoint, { data: { url: link } })
  assert.equal(signInRequired.status, 401)
  await signInRequired.json()

  const cookie = await signIn()
  const requestCount = upstreamRequests
  const resolve = (url) => call(endpoint, { cookie, data: { url } })
  const pasted = await resolve('  ' + workspace + new URLSearchParams({
    'team-id': projectId, 'board-id': desktopId.toUpperCase(), 'page-id': pageId, 'file-id': fileId,
  }) + '  ')
  assert.equal(pasted.status, 200)
  assert.equal(pasted.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await pasted.json(), { fileId, pageId, boardId: desktopId })

  for (const [url, message] of [
    ['', /Paste a Penpot board link/],
    ['not a url', /doesn’t look like a URL/],
    ['https://other.example.test/#/workspace?' + fragment, /server you’re signed in to/],
    [upstreamOrigin.replace('://', '://name:password@') + '/#/workspace?' + fragment, /server you’re signed in to/],
    ['blob:' + link, /server you’re signed in to/],
    [upstreamOrigin + '/#/view?' + fragment, /isn’t a Penpot workspace board link/],
    [link.replace('&board-id=' + desktopId, ''), /doesn’t identify a board/],
    [link.replace(desktopId, 'not-an-id'), /doesn’t identify a board/],
    [link + '&board-id=' + mobileId, /doesn’t identify a board/],
    [link + '&unused=' + 'a'.repeat(2048), /too long/],
  ]) {
    const response = await resolve(url)
    assert.equal(response.status, 400, url)
    assert.match((await response.json()).message, message)
  }
  assert.equal(upstreamRequests, requestCount, 'mapping a link must not make any upstream request')
})

test('page lists are revalidated per session and not served after permission is lost', async () => {
  const first = await signIn()
  const second = await signIn()
  async function list(cookie) {
    const response = await call(filePagesPath, { cookie })
    return { status: response.status, data: await response.json() }
  }
  const previous = upstream.fileRequests.length
  try {
    assert.equal((await list(first)).data[0].name, 'Project workspace')
    assert.equal((await list(first)).data[0].name, 'Project workspace')
    assert.equal((await list(second)).data[0].name, 'Project workspace')
    upstream.file.name = 'Renamed page'
    upstream.file.revision++
    assert.equal((await list(first)).data[0].name, 'Renamed page')
    upstream.file.available = false
    const unavailable = await list(first)
    assert.equal(unavailable.status, 404)
    assert.equal(Array.isArray(unavailable.data), false)
    assert.deepEqual(upstream.fileRequests.slice(previous), [undefined, '"file-1"', undefined, '"file-1"', '"file-2"'])
  } finally {
    upstream.file.name = 'Project workspace'
    upstream.file.revision++
    upstream.file.available = true
  }
})

test('thumbnail and Transit export return non-cacheable PNGs; hidden boards are not rendered', async () => {
  const cookie = await signIn()
  const request = (id, suffix) => call(boardPath + '/' + id + '/' + suffix, { cookie })
  const previous = upstream.renders.length
  for (const [id, suffix] of [[desktopId, 'thumbnail'], [desktopId, 'image'], [componentId, 'image']]) {
    const response = await request(id, suffix)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'image/png')
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(Buffer.from(await response.arrayBuffer()).subarray(0, 8), Buffer.from('89504e470d0a1a0a', 'hex'))
  }
  const hidden = await request(hiddenId, 'image')
  assert.equal(hidden.status, 404)
  await hidden.json()
  const unknown = await request('invalid-id', 'image')
  assert.equal(unknown.status, 400)
  await unknown.json()
  assert.deepEqual(upstream.renders.slice(previous), [{ boardId: desktopId, scale: 2 }, { boardId: componentId, scale: 2 }])
})

test('signing out clears only the current viewer session and signs it out upstream', async () => {
  const first = await signIn()
  const second = await signIn()
  assert.notEqual(first, second)
  const count = upstream.sessions.size
  const logout = await call('/session', { cookie: first, method: 'DELETE' })
  assert.equal(logout.status, 204)
  assert.match(logout.headers.get('set-cookie'), /^boardview_session=;/)
  assert.equal(upstream.sessions.size, count - 1)
  const stale = await call('/projects', { cookie: first })
  assert.equal(stale.status, 401)
  await stale.json()
  const active = await call('/projects', { cookie: second })
  assert.equal(active.status, 200)
  await active.json()
})

test('the viewer drops its local session when the Penpot session expires', async () => {
  const cookie = await signIn()
  upstream.sessions.clear()
  const response = await call('/session', { cookie })
  assert.equal(response.status, 401)
  assert.match(response.headers.get('set-cookie'), /^boardview_session=;/)
  await response.json()
})

test('small boards render at up to 2× and very large boards get bounded previews', () => {
  assert.equal(exportScale({ width: 1080, height: 720 }), 2)
  const scale = exportScale({ width: 8000, height: 8000 })
  assert.equal(scale, 0.5)
  assert.deepEqual(pageBoards({ objects: { [ROOT_ID]: { id: ROOT_ID, shapes: [] } } }), [])
})

test('in-memory sessions have a fixed lifetime and enforce their capacity', () => {
  let time = 0
  let cookie
  const req = { headers: {} }
  const res = { cookie: (name, value) => { cookie = name + '=' + value } }
  const sessions = createSessionStore({ maxSessions: 1, now: () => time })
  const account = { profile: { id: profileId }, token: 'upstream-token' }
  sessions.start(req, res, account)
  assert.equal(sessions.get({ headers: { cookie } }).token, account.token)
  assert.throws(() => sessions.start(req, res, account), { status: 503 })
  time = 12 * 60 * 60 * 1000
  assert.equal(sessions.get({ headers: { cookie } }), null)
  sessions.start(req, res, account)
  assert.ok(sessions.get({ headers: { cookie } }))
})

test('the asset client reads only explicitly configured storage and does not forward a Penpot cookie', async () => {
  const origin = 'https://penpot.example.test'
  const storageOrigin = 'https://assets.example.test'
  const requests = []
  const fetchImpl = async (url, options) => {
    requests.push({ url, options })
    return url.origin === origin ? Response.redirect(storageOrigin + '/signed-image', 307) :
      new Response(Uint8Array.of(1, 2, 3), { headers: { 'content-type': 'image/png' } })
  }
  const session = { token: 'fixture-token' }
  await assert.rejects(new PenpotClient({ origin, fetchImpl }).image(session, desktopId), /unconfigured asset storage/)
  assert.equal(requests.length, 1)
  const image = await new PenpotClient({ origin, storageOrigin, fetchImpl }).image(session, desktopId)
  assert.equal(image.type, 'image/png')
  assert.equal(requests[1].options.headers.Cookie, 'auth-token=fixture-token')
  assert.equal(requests[2].options.headers.Cookie, undefined)
  assert.equal(requests[2].options.redirect, 'manual')
  assert.equal(requests[2].url.origin, storageOrigin)
})
