'use strict'
// Route/principal guard pattern adapted from Transit (MIT).
// Copyright (c) 2026 yyy622hhh; Copyright (c) 2025 Tony Liu. See LICENSE.
// Komari's sandbox uses compatibility module names, not node: imports.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const server = require('server')
const manifest = require('./komari-plugin.json')
const { Coordinator, policy, keys, UUID } = require('./protocol.cjs')
const { publicSummary } = require('./public-summary.cjs')
const { ClientRequestLimiter } = require('./request-limits.cjs')
const { Store } = require('./storage.cjs')
const { QualityCoordinator } = require('./tcpquality.cjs')

// Empty manifest constraint is supported by Komari. Require the actual host
// surface before restoring state or registering any route; never infer it from
// a server version. Request principals remain checked on every private route.
for (const [module, methods] of [
  [crypto, ['randomBytes']],
  [fs, ['mkdirSync', 'existsSync', 'readFileSync', 'unlinkSync', 'writeFileSync', 'renameSync']],
  [path, ['join']],
  [server, ['route', 'getConfig']],
]) {
  if (!module || methods.some(method => typeof module[method] !== 'function'))
    throw new Error('incompatible Komari plugin host capabilities')
}
if (typeof __storageDir__ !== 'string' || !__storageDir__)
  throw new Error('private plugin storage unavailable')

const ROOT = '/api/enhanced-route-probe/v1'
const coordinator = new Coordinator(() => crypto.randomBytes(24).toString('hex'))
const limiter = new ClientRequestLimiter()
const storage = new Store(fs, path, typeof __storageDir__ === 'string' ? __storageDir__ : '', coordinator)
storage.restore()
const quality = new QualityCoordinator(() => crypto.randomBytes(24).toString('hex'))
const qualityStorage = new Store(fs, path, path.join(__storageDir__, 'tcpquality'), quality)
qualityStorage.restore()
function mutateQuality(action) {
  const before = quality.exportState()
  quality.reports = { ...quality.reports }
  quality.schedules = { ...quality.schedules }
  try {
    const result = action()
    qualityStorage.save()
    return result
  }
  catch (error) {
    quality.reports = before.reports
    quality.schedules = before.schedules
    throw error
  }
}

function json(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}
function admin(req) {
  const p = req.context && req.context.principal
  return p && p.type === 'user' && Array.isArray(p.roles) && p.roles.includes('admin')
    && req.headers['x-enhanced-route'] === '1'
    && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
}
function agent(req) {
  const p = req.context && req.context.principal
  return p && p.type === 'agent' && UUID.test(p.client_uuid) ? p.client_uuid : null
}
function body(req) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json') || !req.body || req.body.length > 16384)
    throw new TypeError('bounded JSON required')
  return JSON.parse(req.body)
}
function route(method, name, isAdmin, handler) {
  server.route(method, `${ROOT}/${name}`, async (req, res) => {
    const uuid = isAdmin ? null : agent(req)
    if (isAdmin ? !admin(req) : !uuid)
      return json(res, isAdmin ? 403 : 401, { error: 'authentication-required' })
    if (uuid) {
      const retry = limiter.take(uuid, name)
      if (retry) {
        res.setHeader('Retry-After', String(retry))
        return json(res, 429, { error: 'rate-limited' })
      }
    }
    try {
      const config = policy(await server.getConfig())
      if (!storage.healthy)
        storage.save()
      const value = handler(req, uuid, config)
      if (method === 'POST')
        storage.save()
      return json(res, 200, value)
    }
    catch (error) {
      if (!storage.healthy || !qualityStorage.healthy)
        return json(res, 503, { error: 'storage-unavailable' })
      // Never echo raw request bodies, tokens, paths or exceptions into HTTP/logs.
      return json(res, error instanceof SyntaxError || error instanceof TypeError ? 400 : 409, { error: 'invalid-or-conflicting-request' })
    }
  })
}
function load() {
  server.route('GET', `${ROOT}/summary`, async (_req, res) => {
    try {
      const config = policy(await server.getConfig())
      if (!config.publicSummaryEnabled)
        return json(res, 403, { error: 'public-summary-disabled' })
      if (!storage.healthy || !qualityStorage.healthy)
        return json(res, 503, { error: 'storage-unavailable' })
      return json(res, 200, quality.project(publicSummary(coordinator.snapshot(config)), config))
    }
    catch {
      return json(res, 503, { error: 'summary-unavailable' })
    }
  })
  route('GET', 'snapshot', true, (_req, _uuid, config) => quality.project(coordinator.snapshot(config), config))
  route('GET', 'health', true, () => ({ schema: 1, version: manifest.version, storage: storage.healthy && qualityStorage.healthy ? 'healthy' : 'unavailable', readAccess: 'admin-only' }))
  // Private installer checkpoint: contains short-lived leases, never request it
  // from the public theme or log it. Restore is bounded and requires policy OFF.
  route('GET', 'checkpoint', true, () => coordinator.exportState())
  route('POST', 'restore-node', true, (req, _uuid, config) => {
    const data = body(req)
    keys(data, ['uuid', 'node'])
    if (typeof data.uuid !== 'string' || !UUID.test(data.uuid))
      throw new TypeError('UUID required')
    return coordinator.restoreNode(data.uuid, data.node, config)
  })
  route('POST', 'register', false, (req, uuid) => {
    const data = body(req)
    keys(data, ['token', 'helper_version'])
    return coordinator.register(uuid, data.helper_version)
  })
  route('POST', 'enqueue', true, (req, _uuid, config) => {
    const data = body(req)
    keys(data, ['uuid', 'city'])
    const job = coordinator.enqueue(data.uuid, data.city, config)
    return { queued: true, job_id: job.id }
  })
  route('POST', 'poll', false, (req, uuid, config) => {
    const data = body(req)
    keys(data, ['token', 'helper_version'])
    if (config.nodes[uuid]?.collector === 'tcpquality')
      return mutateQuality(() => quality.poll(uuid, config, data.helper_version))
    return coordinator.poll(uuid, config, data.helper_version)
  })
  route('POST', 'result', false, (req, uuid, config) => {
    const data = body(req)
    if (data.kind !== 'tcpquality')
      return coordinator.submit(uuid, data, config)
    keys(data, ['token', 'kind', 'report', 'job_id'])
    return mutateQuality(() => {
      quality.accept(uuid, data.report, config, data.job_id)
      return { accepted: true, collector: 'tcpquality' }
    })
  })
}
globalThis.load = load
globalThis.unload = () => {
  storage.save()
  qualityStorage.save()
}
