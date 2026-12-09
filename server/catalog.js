export const ROOT_ID = '00000000-0000-0000-0000-000000000000'
export const isId = (value) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)

const displayName = (value, fallback) => typeof value === 'string' && value.trim() ? value : fallback
const dimension = (value) => Number.isFinite(value) && value > 0 ? value : null

export function label(entry, fallback) {
  return { id: entry.id, name: displayName(entry.name, fallback) }
}

export function filePages(file) {
  const { pages, pagesIndex } = file.data ?? {}
  if (!Array.isArray(pages) || !pagesIndex) throw new Error('Unexpected Penpot file data')
  return pages.filter(isId).map((id) => ({ id, name: displayName(pagesIndex[id]?.name, 'Untitled page') }))
}

export function boardKind(shape) {
  if (!isId(shape?.id) || shape.id === ROOT_ID || shape.hidden === true) return null
  const component = isId(shape.componentId)
  if (component && shape.mainInstance === true) return 'component'
  if (shape.type === 'frame' && shape.hideInViewer !== true &&
    (shape.frameId === ROOT_ID || shape.parentId === ROOT_ID)) return 'screen'
  return component ? 'component' : null
}

export function boardInfo(shape, kind = boardKind(shape)) {
  return {
    ...label(shape, kind === 'component' ? 'Untitled component' : 'Untitled board'),
    kind,
    width: dimension(shape.width) ?? dimension(shape.selrect?.width),
    height: dimension(shape.height) ?? dimension(shape.selrect?.height),
  }
}

function orderedShapes(objects) {
  const result = []
  const seen = new Set()
  const queue = [...(objects[ROOT_ID]?.shapes ?? [])].reverse()
  while (queue.length) {
    const id = queue.pop()
    const shape = objects[id]
    if (!shape || seen.has(id)) continue
    seen.add(id)
    result.push(shape)
    for (let index = (shape.shapes?.length ?? 0) - 1; index >= 0; index--) queue.push(shape.shapes[index])
  }
  return [...result, ...Object.values(objects).filter((shape) => !seen.has(shape.id))]
}

export function pageBoards(page) {
  if (!page.objects || typeof page.objects !== 'object') throw new Error('Unexpected Penpot page data')
  const screens = []
  const components = new Map()
  for (const shape of orderedShapes(page.objects)) {
    const kind = boardKind(shape)
    if (kind === 'screen') {
      screens.push(boardInfo(shape, kind))
    } else if (kind === 'component') {
      // Avoid listing hundreds of identical component copies. Keep differently named variants.
      const key = JSON.stringify([shape.componentFile, shape.componentId, shape.name])
      if (!components.has(key) || shape.mainInstance === true) components.set(key, boardInfo(shape, kind))
    }
  }
  return [...screens, ...components.values()]
}

export function thumbnailId(thumbnails, fileId, pageId, boardId) {
  const id = thumbnails?.[fileId + '/' + pageId + '/' + boardId + '/frame']
  return isId(id) ? id : null
}

export function exportScale(board) {
  const { width, height } = board
  if (!width || !height) return 1
  return Math.min(2, 4096 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)))
}

export async function mapConcurrent(items, limit, visit) {
  const result = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(items.length, limit) }, async () => {
    while (next < items.length) {
      const index = next++
      result[index] = await visit(items[index], index)
    }
  }))
  return result
}
