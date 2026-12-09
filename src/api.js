const segment = encodeURIComponent
const pagePath = ({ fileId, pageId }) => '/files/' + segment(fileId) + '/pages/' + segment(pageId) + '/boards'
let onUnauthorized = () => {}

export function onSessionExpired(notify) {
  onUnauthorized = notify
}

async function request(path, { method = 'GET', data, signal, image = false, notify = true } = {}) {
  let response
  try {
    response = await fetch('/api' + path, {
      method, signal, cache: 'no-store', credentials: 'same-origin',
      headers: {
        Accept: image ? 'image/png,image/webp,image/jpeg' : 'application/json',
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Can’t connect right now. Check your internet connection and try again.')
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    if (response.status === 401 && notify) onUnauthorized()
    throw Object.assign(new Error(payload.message || 'Something went wrong. Please try again.'), { status: response.status })
  }
  if (response.status === 204) return
  return image ? response.blob() : response.json()
}

export const api = {
  session: () => request('/session', { notify: false }),
  login: (data) => request('/session', { method: 'POST', data, notify: false }),
  logout: () => request('/session', { method: 'DELETE', notify: false }),
  resolveBoardLink: (url, signal) => request('/board-links/resolve', { method: 'POST', data: { url }, signal }),
  projects: (signal) => request('/projects', { signal }),
  projectFiles: (id, signal) => request('/projects/' + segment(id) + '/files', { signal }),
  filePages: (id, signal) => request('/files/' + segment(id) + '/pages', { signal }),
  boards: (params, signal) => request(pagePath(params), { signal }),
  image: (params, signal) => request(pagePath(params) + '/' + segment(params.boardId) + '/image', { image: true, signal }),
  thumbnail: (params, id) => '/api' + pagePath(params) + '/' + segment(id) + '/thumbnail',
}
