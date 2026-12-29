import type { TrafficCycleSnapshot, TrafficPeriod } from '@/utils/trafficCycle'
import { trafficSnapshot } from '@/utils/trafficCycle'

const MAX_SAMPLE_AGE = 5 * 60_000
const CLOCK_SKEW = 30_000

function validCounter(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function nodeGuardQuotaSnapshot(raw: unknown, uuid: string, period: TrafficPeriod, now: number): TrafficCycleSnapshot {
  const source = 'node-traffic-guard' as const
  const sample = raw as { schema?: number, source?: string, node?: string, start?: number, end?: number, measured?: number, up?: number, down?: number, complete?: boolean } | null
  const measured = sample?.measured
  if (sample?.schema !== 1 || sample.source !== source || sample.node !== uuid || sample.start !== period.start || sample.end !== period.end
    || !validCounter(measured) || measured < period.start || measured >= period.end || measured > now + CLOCK_SKEW || now - measured >= MAX_SAMPLE_AGE
    || !validCounter(sample.up) || !validCounter(sample.down) || !validCounter(sample.up + sample.down) || typeof sample.complete !== 'boolean') {
    return { ...trafficSnapshot('insufficient', period, now, '节点流量守护数据待更新'), source }
  }

  return {
    status: sample.complete ? 'ready' : 'partial',
    period,
    asOf: measured,
    up: sample.up,
    down: sample.down,
    source,
    reason: sample.complete ? '节点流量守护双向累计' : '节点流量守护仅有本周期部分记录，剩余额度未知',
  }
}
