const UUID = '00000000-0000-4000-8000-000000000001'
const TARGETS = { telecom: '61.166.150.123', unicom: '221.3.131.11', mobile: '211.139.29.150' }
function nativeFixture(at = '2026-07-25T11:00:00.000Z') {
  return { schema: 2, uuid: UUID, city: 'kunming', source: 'helper', collectedAt: at, protocols: ['icmp'], carriers: Object.fromEntries(Object.entries(TARGETS).map(([carrier, target], index) => [carrier, { icmp: {
    protocol: 'icmp',
    family: 4,
    direction: 'node-to-cn',
    target: `kunming-${carrier}`,
    collectedAt: at,
    status: 'ok',
    reachedTarget: true,
    hops: [{ ttl: 1, ips: ['8.8.8.8'], asns: [15169], asnSource: 'team-cymru' }, { ttl: 29, ips: [target], asns: [[4134], [4837], [58453]][index], asnSource: 'team-cymru' }, { ttl: 30, ips: [target], asns: [[4134], [4837], [9808]][index], asnSource: 'team-cymru' }],
    asnLookup: { enabled: true, queries: 3, cacheHits: 0, failures: 0 },
  } }])) }
}
module.exports = { nativeFixture, UUID }
