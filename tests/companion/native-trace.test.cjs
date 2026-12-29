const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { test } = require('node:test')
const { Coordinator, policy, normalizeResult } = require('../../companion/enhanced-route-probe/protocol.cjs')
const { publicSummary } = require('../../companion/enhanced-route-probe/public-summary.cjs')
const { nativeFixture, UUID } = require('./native-trace-fixture.cjs')

const NOW = Date.parse(nativeFixture().collectedAt)

test('Kunming ICMP lease, private 30-hop evidence, public ASN-only summary and stored restore', () => {
  const config = policy({ enabled: true, nodes: { [UUID]: { enabled: true, city: 'kunming', periodMinutes: 60, collector: 'native-traceroute' } } })
  const coordinator = new Coordinator(() => randomBytes(24).toString('hex'), () => NOW)
  const job = coordinator.poll(UUID, config, '0.4.2').job
  const result = nativeFixture()
  const body = { uuid: UUID, job_id: job.id, lease: job.lease, result }
  assert.throws(() => coordinator.submit('00000000-0000-4000-8000-000000000002', body, config))
  assert.throws(() => coordinator.submit(UUID, { ...body, lease: '0'.repeat(48) }, config))
  assert(coordinator.submit(UUID, body, config).accepted)
  const summary = publicSummary(coordinator.snapshot(config), NOW)
  assert.equal(summary.nodes[UUID].latest.city, 'kunming')
  assert.equal(summary.nodes[UUID].latest.carriers.telecom.hops.at(-1).ttl, 30)
  assert(!JSON.stringify(summary).includes('61.166.150.123'))
  assert(!JSON.stringify(summary).includes('lease'))
  const restored = new Coordinator(() => randomBytes(24).toString('hex'), () => NOW)
  restored.importState(coordinator.exportState())
  assert.deepEqual(restored.snapshot(config).nodes[UUID].latest, result)
  assert.equal(Object.keys(publicSummary(coordinator.snapshot(config), NOW + 86400000).nodes).length, 0)
})

for (const [name, mutate] of [
  ['other city', (r) => { r.city = 'beijing' }],
  ['mislabelled protocol', (r) => { r.carriers.telecom.icmp.protocol = 'udp' }],
  ['unbounded TTL', (r) => { r.carriers.telecom.icmp.hops[0].ttl = 31 }],
  ['wrong carrier target', (r) => { r.carriers.telecom.icmp.target = 'kunming-mobile' }],
  ['unsupported mixed protocol', (r) => { r.protocols.push('tcp') }],
  ['forged reachability', (r) => { r.carriers.telecom.icmp.hops = [] }],
]) {
  test(`native contract rejects ${name}`, () => {
    const value = nativeFixture()
    mutate(value)
    assert.throws(() => normalizeResult(value, UUID, 'kunming', NOW))
  })
}
