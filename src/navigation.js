export const projectsRoute = { name: 'projects' }
export const projectRoute = (projectId) => ({ name: 'pages', params: { projectId } })
export const pageRoute = ({ projectId, fileId, pageId }) => ({
  name: projectId ? 'boards' : 'linked-page', params: { ...(projectId && { projectId }), fileId, pageId },
})
export const boardRoute = (params, boardId) => ({
  name: params.projectId ? 'board' : 'linked-board', params: { ...pageRoute(params).params, boardId },
})

export function afterLogin(route, router) {
  const redirect = route.query.next
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) {
    const target = router.resolve(redirect)
    if (target.name && !['login', 'not-found'].includes(target.name)) return target.fullPath
  }
  return projectsRoute
}
