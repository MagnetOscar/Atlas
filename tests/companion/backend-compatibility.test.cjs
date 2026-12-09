'use strict'
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')

const entry = path.resolve(__dirname, '../../companion/enhanced-route-probe/script.js')
const nativeRequire = createRequire(entry)
function host(overrides = {}, storage = '/isolated-plugin') {
  const writes = []
  const routes = new Map()
  const files = new Map()
  const modules = {
    crypto,
    path,
    fs: {
      mkdirSync() {},
      existsSync: name => files.has(name),
      readFileSync: name => files.get(name),
      unlinkSync: name => files.delete(name),
      writeFileSync(name, data) {
        writes.push(name)
        files.set(name, data)
      },
      renameSync(from, to) {
        files.set(to, files.get(from))
        files.delete(from)
      },
    },
    server: { route: (method, name, handler) => routes.set(`${method} ${name}`, handler), getConfig: async () => ({}) },
    ...overrides,
  }
  const context = { require: name => Object.hasOwn(modules, name) ? modules[name] : nativeRequire(name), __storageDir__: storage }
  const start = () => {
    vm.runInNewContext(fs.readFileSync(entry, 'utf8'), context)
    context.load()
  }
  return { context, start, writes, routes }
}
async function request(h, route, context, headers = {}, body) {
  const response = {
    statusCode: 0,
    setHeader() {},
    end(data) { this.data = JSON.parse(data) },
  }
  await h.routes.get(route)({ context, headers, body }, response)
  return response
}

test('native plugin and TQ declarations impose no backend version identity', () => {
  for (const name of ['enhanced-route-probe/komari-plugin.json', 'tcpquality/attachment.json'])
    assert.equal(nativeRequire(`../${name}`).komari, '')
})
test('plugin requires actual host functions and private storage before any state write or route', () => {
  for (const overrides of [{ server: {} }, { crypto: {} }, { fs: {} }, { path: {} }]) {
    const h = host(overrides)
    assert.throws(h.start, /incompatible Komari plugin host capabilities/)
    assert.equal(h.writes.length, 0)
    assert.equal(h.routes.size, 0)
  }
  const h = host({}, '')
  assert.throws(h.start, /private plugin storage unavailable/)
  assert.equal(h.writes.length, 0)
})
test('version-independent plugin still denies anonymous, non-admin and cross-origin private access', async () => {
  const h = host()
  h.start()
  const endpoint = 'GET /api/enhanced-route-probe/v1/health'
  for (const principal of [undefined, { type: 'user', roles: [] }, { type: 'agent', client_uuid: '00000000-0000-4000-8000-000000000001' }])
    assert.equal((await request(h, endpoint, { principal }, { 'x-enhanced-route': '1' })).statusCode, 403)
  const principal = { type: 'user', roles: ['admin'] }
  assert.equal((await request(h, endpoint, { principal }, { 'x-enhanced-route': '1', 'sec-fetch-site': 'cross-site' })).statusCode, 403)
  const ok = await request(h, endpoint, { principal }, { 'x-enhanced-route': '1' })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.data.schema, 1)
  assert.equal(ok.data.storage, 'healthy')
  assert.equal(ok.data.readAccess, 'admin-only')
  assert.equal((await request(h, 'GET /api/enhanced-route-probe/v1/summary', {})).statusCode, 403)
  assert.equal((await request(h, 'POST /api/enhanced-route-probe/v1/poll', {})).statusCode, 401)
})
test('Full installer capability and native response contracts', () => {
  const r = spawnSync('python3', ['-B', 'tests/full/test_compatibility.py'], { cwd: path.resolve(__dirname, '../..'), encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr || r.error?.message)
})

test('Linux Full package, rollback, private-file and transport regression suites', { skip: process.platform !== 'linux', timeout: 180000 }, () => {
  const root = path.resolve(__dirname, '../..')
  fs.mkdirSync(path.join(root, 'test-results/full'), { recursive: true })
  for (const [command, args] of [
    ['bun', ['run', 'build']],
    ['python3', ['-B', 'scripts/package-full.py']],
    ['python3', ['-B', '-m', 'unittest', 'discover', '-s', 'tests/full', '-p', 'test_*.py']],
  ]) {
    const r = spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 150000, maxBuffer: 8 * 1024 * 1024 })
    assert.equal(r.status, 0, r.stderr || r.stdout || r.error?.message)
  }
})

test('official TcpQuality latest downloads, prepares and starts its guest shell', { skip: process.platform !== 'linux', timeout: 300000 }, (t) => {
  const root = path.resolve(__dirname, '../..')
  fs.mkdirSync(path.join(root, 'test-results/full'), { recursive: true })
  const r = spawnSync('python3', ['-B', 'tests/integration/tcpquality-latest.py'], { cwd: root, encoding: 'utf8', timeout: 290000, maxBuffer: 2 * 1024 * 1024 })
  assert.equal(r.status, 0, r.stderr || r.stdout || r.error?.message)
  t.diagnostic(r.stdout.trim())
})
