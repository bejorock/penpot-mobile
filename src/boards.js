const boardNames = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
export const sortBoards = (boards) => [...boards].sort((a, b) => boardNames.compare(a.name, b.name))

export function dimensions(board) {
  if (!board?.width || !board?.height) return null
  return Math.round(board.width) + ' × ' + Math.round(board.height)
}
