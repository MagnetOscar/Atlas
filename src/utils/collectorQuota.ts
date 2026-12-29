import type { CollectorQuotaSource } from '@/utils/resetSchedule'
import type { TrafficCycleSnapshot, TrafficPeriod } from '@/utils/trafficCycle'
import { trafficSnapshot } from '@/utils/trafficCycle'

const CLOCK_SKEW = 30_000
const OCI_MAX_AGE = 6 * 60 * 60_000
const GUARD_MAX_AGE = 5 * 60_000

function validCounter(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function collectorQuotaSnapshot(raw: unknown, source: CollectorQuotaSource, uuid: string, period: TrafficPeriod, now: number): TrafficCycleSnapshot {
  const waiting = { ...trafficSnapshot('insufficient', period, now, source === 'oci-billed-egress' ? 'OCI 出站用量待更新' : '节点流量守护数据待更新'), source }
  const sample = raw as { schema?: number, source?: string, node?: string, start?: number, end?: number, measured?: number, quantityGb?: number, up?: number, down?: number, complete?: boolean } | null
  const measured = sample?.measured
  if (sample?.schema !== 1 || sample.source !== source || sample.node !== uuid || sample.start !== period.start || sample.end !== period.end
    || !validCounter(measured) || measured < period.start || measured >= period.end || measured > now + CLOCK_SKEW
    || now - measured >= (source === 'oci-billed-egress' ? OCI_MAX_AGE : GUARD_MAX_AGE)) {
    return waiting
  }

  if (source === 'oci-billed-egress') {
    // Keep the official billing GB quantity in SI display units. The OCI API
    // does not supply a raw network byte counter for this SKU.
    if (typeof sample.quantityGb !== 'number' || sample.quantityGb < 0)
      return waiting
    const displayBytes = Math.round(sample.quantityGb * 1_000_000_000)
    if (!validCounter(displayBytes))
      return waiting
    return { status: 'ready', period, asOf: measured, up: displayBytes, down: null, source, reason: 'OCI 官方出站计费用量' }
  }

  if (!validCounter(sample.up) || !validCounter(sample.down) || !validCounter(sample.up + sample.down) || typeof sample.complete !== 'boolean')
    return waiting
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
