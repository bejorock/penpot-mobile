import { existsSync } from 'node:fs'
import { createViewerServer } from './app.js'
import { readConfig } from './config.js'
import { PenpotClient } from './penpot.js'

try {
  const dev = process.argv.includes('--dev')
  if (!dev && !existsSync(new URL('../dist/index.html', import.meta.url))) {
    throw new Error('No production build was found. Run npm run build first.')
  }
  const config = readConfig(process.env)
  const penpot = new PenpotClient(config)
  const server = await createViewerServer({ ...config, penpot, dev })
  server.listen(config.port, config.host, () => {
    console.log(`Boardview listening on http://${server.address().address}:${config.port} (Penpot: ${config.origin})`)
  })
  server.on('error', (error) => {
    console.error(error.message)
    process.exitCode = 1
  })
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
