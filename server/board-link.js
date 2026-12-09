import { isId } from './catalog.js'
import { AppError } from './errors.js'

const workspaceHash = '#/workspace?'
const copyLinkHint = 'In Penpot, right-click the board and choose Copy link.'

export function parseBoardLink(value, penpotOrigin) {
  if (typeof value !== 'string' || !value.trim()) throw new AppError(400, 'Paste a Penpot board link first.')
  if (value.length > 2048) throw new AppError(400, 'This link is too long. ' + copyLinkHint)

  let url
  try {
    url = new URL(value.trim())
  } catch {
    throw new AppError(400, 'That doesn’t look like a URL. ' + copyLinkHint)
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.origin !== penpotOrigin || url.username || url.password) {
    throw new AppError(400, 'Use a board link from the Penpot server you’re signed in to.')
  }
  if (url.pathname !== '/' || !url.hash.startsWith(workspaceHash)) {
    throw new AppError(400, 'This isn’t a Penpot workspace board link. ' + copyLinkHint)
  }

  // Use only the three IDs needed by the viewer. Never fetch the pasted URL.
  const params = new URLSearchParams(url.hash.slice(workspaceHash.length))
  const id = (key) => {
    const values = params.getAll(key)
    if (values.length !== 1 || !isId(values[0])) {
      throw new AppError(400, 'This link doesn’t identify a board. ' + copyLinkHint)
    }
    return values[0].toLowerCase()
  }
  return { fileId: id('file-id'), pageId: id('page-id'), boardId: id('board-id') }
}
