import type { TrafficCycleSnapshot, TrafficPeriod } from '@/utils/trafficCycle'
import { trafficSnapshot } from '@/utils/trafficCycle'

export function ociQuotaSnapshot(raw: unknown, uuid: string, period: TrafficPeriod, now: number): TrafficCycleSnapshot {
  const source = 'oci-billed-egress' as const
  const waiting = { ...trafficSnapshot('insufficient', period, now, 'OCI 官方出站用量待更新'), source }
  const sample = raw as { schema?: unknown, source?: unknown, node?: unknown, start?: unknown, end?: unknown, measured?: unknown, quantityGb?: unknown, unit?: unknown } | null
  if (sample?.schema !== 1 || sample.source !== source || sample.node !== uuid || sample.start !== period.start || sample.end !== period.end
    || typeof sample.measured !== 'number' || !Number.isSafeInteger(sample.measured) || sample.measured < period.start || sample.measured >= period.end
    || sample.measured > now + 30000 || now - sample.measured >= 6 * 3600000
    || sample.unit !== 'GB Months' || typeof sample.quantityGb !== 'number' || !Number.isFinite(sample.quantityGb) || sample.quantityGb < 0) {
    return waiting
  }
  // The usage API supplies the billing SKU quantity in GB, rather than a raw
  // NIC byte counter. Preserve that official quantity for SI presentation.
  const displayBytes = Math.round(sample.quantityGb * 1e9)
  if (!Number.isSafeInteger(displayBytes) || displayBytes < 0)
    return waiting
  return { status: 'ready', period, asOf: sample.measured, up: displayBytes, down: null, source, reason: 'OCI 官方已上报出站计费用量' }
}
