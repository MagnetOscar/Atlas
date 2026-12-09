import type { NodePingTaskStatsState } from '../../src/composables/useNodePingStats'
import { expect, test } from '@playwright/test'
import { aggregateChinaCarrierPingStats } from '../../src/utils/carrierPing'
import { pingAddressFamily } from '../../src/utils/pingAddressFamily'
import { deriveTransitCarrierPing } from '../../src/utils/transitCarrierPing'

function task(id: number, name: string, loss: number, latency: number | null, family?: NodePingTaskStatsState['family']): NodePingTaskStatsState {
  return { id, name, family, hasLatency: latency !== null, stats: { avgLatency: latency ?? 0, avgLoss: loss, avgVolatility: 0, hasData: true, history: [{ time: '2026-11-24T12:00:00Z', latency, loss }] } }
}

test('mixed families retain independent loss, latency and history rather than ~50% IPv4 loss', () => {
  const tasks = [task(1, '电信云南 v4', 0.82, 174), task(2, '电信北京 v4', 0.82, 176), task(3, '电信云南 v6', 100, null), task(4, '电信北京 v6', 100, null)]
  const before = JSON.stringify(tasks)
  const row = aggregateChinaCarrierPingStats(tasks).find(c => c.key === 'telecom')!
  expect(row.family).toBe('ipv4')
  expect(row.stats.avgLoss).toBeCloseTo(0.82)
  expect(row.stats.avgLatency).toBe(175)
  expect(row.families.ipv6.stats.avgLoss).toBe(100)
  expect(row.families.ipv6.hasLatency).toBe(false)
  expect(row.families.ipv4.stats.history[0]!.loss).toBeCloseTo(0.82)
  expect(row.families.ipv6.stats.history[0]!.loss).toBe(100)
  expect(JSON.stringify(tasks)).toBe(before)
})

test('IPv6-only nodes keep their measurements and 100% IPv4 failures never select a healthier family', () => {
  const row = aggregateChinaCarrierPingStats([task(1, '联通 IPv6', 2, 95)])[0]!
  expect(row.family).toBe('ipv6')
  expect(row.stats.avgLoss).toBe(2)
  const failed = aggregateChinaCarrierPingStats([task(1, '联通 v4', 100, null), task(2, '联通 v6', 0, 50)])[0]!
  expect(failed.family).toBe('ipv4')
  expect(failed.stats.avgLoss).toBe(100)
  expect(failed.hasLatency).toBe(false)
})

test('unknown legacy tasks remain visible separately and missing data never becomes healthy zero loss', () => {
  expect(aggregateChinaCarrierPingStats([task(1, '移动北京', 12, 60)])[2]!.family).toBe('unknown')
  const row = aggregateChinaCarrierPingStats([task(1, '移动 v4', 1, 55), task(2, '移动北京', 90, 190)])[2]!
  expect(row.stats.avgLoss).toBe(1)
  expect(row.families.unknown.stats.avgLoss).toBe(90)
  const absent = aggregateChinaCarrierPingStats([])[0]!
  expect(absent.stats.hasData).toBe(false)
  expect(absent.hasLatency).toBe(false)
})

test('address metadata wins over names, while incidental v6 substrings and ambiguous names stay unknown', () => {
  expect(pingAddressFamily({ name: '电信 v6', target: '192.0.2.1' })).toBe('ipv4')
  expect(pingAddressFamily({ name: '电信 v4', target: '2001:db8::1' })).toBe('ipv6')
  expect(pingAddressFamily({ name: '电信 v4', family: 6 })).toBe('ipv6')
  expect(pingAddressFamily({ name: '移动IPv6' })).toBe('ipv6')
  expect(pingAddressFamily({ name: 'Telecom dev6box' })).toBe('unknown')
  expect(pingAddressFamily({ name: 'Telecom v4/v6' })).toBe('unknown')
  expect(pingAddressFamily({ name: 'Telecom', target: '999.0.0.1' })).toBe('unknown')
})

test('transit keeps carrier families independent without changing the explicitly selected separate relay leg', () => {
  const rows = deriveTransitCarrierPing([task(1, '联通 v4', 2, 60), task(2, '联通 v6', 100, null), task(3, 'Link v6', 1, 10)], 'Link v6')
  expect(rows[0]!.family).toBe('ipv4')
  expect(rows[0]!.stats.avgLatency).toBe(70)
  expect(rows[0]!.stats.avgLoss).toBeCloseTo(2.98)
  expect(rows[0]!.families.ipv6.stats.avgLoss).toBe(100)
})
