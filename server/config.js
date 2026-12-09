function readOrigin(name, value, { httpsOnly = false } = {}) {
  const invalid = () => new Error(name + ' must be an origin such as https://penpot.example.com (no path).')
  let url
  try { url = new URL(value) } catch { throw invalid() }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
    url.search || url.hash || url.pathname !== '/') throw invalid()
  if (url.protocol !== 'https:' && (httpsOnly || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new Error(name + ' must use HTTPS unless it runs on localhost.')
  }
  return url.origin
}

export function readConfig(env) {
  const number = (key, fallback, min, max) => {
    const value = env[key] === undefined ? fallback : Number(env[key])
    if (!Number.isInteger(value) || value < min || value > max) throw new Error('Invalid ' + key)
    return value
  }
  if (!env.PENPOT_ORIGIN?.trim()) throw new Error('Set PENPOT_ORIGIN to your Penpot server’s base URL (see .env.example).')
  const origin = readOrigin('PENPOT_ORIGIN', env.PENPOT_ORIGIN)
  const storageOrigin = env.PENPOT_ASSET_ORIGIN && readOrigin('PENPOT_ASSET_ORIGIN', env.PENPOT_ASSET_ORIGIN, { httpsOnly: true })
  const host = env.HOST || '127.0.0.1'
  const port = number('PORT', 4173, 1, 65535)
  const trustProxy = number('TRUST_PROXY_HOPS', 0, 0, 5)
  const secure = env.SESSION_COOKIE_SECURE === 'true' ||
    (env.SESSION_COOKIE_SECURE !== 'false' && !['127.0.0.1', 'localhost', '::1'].includes(host))
  return { origin, storageOrigin, host, port, secure, trustProxy }
}
