import type { TrafficCycleSnapshot, TrafficPeriod } from '@/utils/trafficCycle'
import { trafficSnapshot } from '@/utils/trafficCycle'

const MAX_SAMPLE_AGE = 10 * 60 * 1000
const CLOCK_SKEW = 30 * 1000

export function providerEgressSnapshot(raw: unknown, uuid: string, period: TrafficPeriod, now: number): TrafficCycleSnapshot {
  const source = 'gcp-standard-egress' as const
  const sample = raw as { schema?: number, node?: string, bytes?: number, start?: number, end?: number, measured?: number } | null
  const bytes = sample?.bytes
  const measured = sample?.measured ?? Number.NaN
  if (sample?.schema !== 1 || sample.node !== uuid || sample.start !== period.start || sample.end !== period.end
    || typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 0
    || !Number.isSafeInteger(measured) || measured < period.start || measured >= period.end
    || measured > now + CLOCK_SKEW || now - measured >= MAX_SAMPLE_AGE) {
    return { ...trafficSnapshot('insufficient', period, now, '公网出站用量待更新'), source }
  }
  return { status: 'ready', period, asOf: now, up: bytes, down: null, source, reason: 'Google Cloud Monitoring 公网出站用量' }
}
