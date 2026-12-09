import { existsSync } from 'node:fs'
import { createViewerServer } from '../server/app.js'
import { PenpotClient } from '../server/penpot.js'
import { createMockPenpot, demo, listenLocal } from './mock-penpot.js'

if (!existsSync(new URL('../dist/index.html', import.meta.url))) {
  console.error('Run npm run build before starting the demo.')
  process.exit(1)
}

const { server: upstream } = createMockPenpot()
try {
  const origin = await listenLocal(upstream)
  const viewer = await createViewerServer({ penpot: new PenpotClient({ origin }) })
  const url = await listenLocal(viewer, Number(process.env.DEMO_PORT || '4174'))
  console.log('Boardview demo: ' + url)
  console.log('Demo sign-in: ' + demo.email + ' / ' + demo.password)
} catch (error) {
  upstream.close()
  console.error(error.message)
  process.exitCode = 1
}
