import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import LoginView from './views/LoginView.vue'
import ProjectsView from './views/ProjectsView.vue'
import PagesView from './views/PagesView.vue'
import GalleryView from './views/GalleryView.vue'
import BoardView from './views/BoardView.vue'
import NotFoundView from './views/NotFoundView.vue'
import './styles.css'

const linkedPagePath = '/files/:fileId/pages/:pageId'
const pagePath = '/projects/:projectId' + linkedPagePath
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView, meta: { title: 'Sign in' } },
    { path: '/', name: 'projects', component: ProjectsView, meta: { title: 'Projects' } },
    { path: '/projects/:projectId', name: 'pages', component: PagesView, props: true, meta: { title: 'Pages' } },
    { path: pagePath, name: 'boards', component: GalleryView, props: true, meta: { title: 'Boards' } },
    { path: pagePath + '/boards/:boardId', name: 'board', component: BoardView, props: true, meta: { title: 'Board viewer' } },
    { path: linkedPagePath, name: 'linked-page', component: GalleryView, props: true, meta: { title: 'Boards' } },
    { path: linkedPagePath + '/boards/:boardId', name: 'linked-board', component: BoardView, props: true, meta: { title: 'Board viewer' } },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: 'Not found' } },
  ],
  scrollBehavior: (_to, _from, saved) => saved || { top: 0 },
})
router.afterEach((route) => {
  document.title = (route.meta.title || 'Penpot Viewer') + ' · Boardview'
})

createApp(App).use(router).mount('#app')
