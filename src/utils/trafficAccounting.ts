import type { TrafficCycleSnapshot } from '@/utils/trafficCycle'
import { trafficByMode } from '@/utils/trafficCycle'

interface TrafficCounters {
  net_total_up?: number
  net_total_down?: number
  traffic_limit?: number
  traffic_limit_type?: string
}

/**
 * Shared view accounting; raw counters remain untouched. An unset cycle may
 * show its explicitly cumulative quota reference, never a cycle remainder.
 */
export function trafficAccounting(node: TrafficCounters | undefined, resetDay: number | undefined, snapshot: TrafficCycleSnapshot | null, configError: string | null = null) {
  const configured = Boolean(resetDay)
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
  const providerEgress = snapshot?.source === 'gcp-standard-egress' || snapshot?.source === 'oci-billed-egress'
  if (providerEgress) {
    const ready = Boolean(node && configured && !configError && snapshot.status === 'ready' && valid(snapshot.up))
    const used = ready ? snapshot.up : null
    const limit = node?.traffic_limit ?? 0
    const limited = valid(limit) && limit > 0
    return {
      configured,
      ready,
      available: ready,
      basis: ready ? 'provider-egress' as const : 'unavailable' as const,
      up: used,
      down: null,
      used,
      percentage: used !== null && limited ? Math.min(100, used / limit * 100) : null,
      remaining: used !== null && limited ? Math.max(0, limit - used) : null,
      label: ready ? '本周期已用' : '数据不足',
    }
  }
  const ready = Boolean(node && configured && !configError && snapshot?.status === 'ready' && valid(snapshot.up) && valid(snapshot.down))
  const partial = Boolean(node && configured && !configError && snapshot?.status === 'partial' && valid(snapshot.up) && valid(snapshot.down))
  const up = ready || partial ? snapshot!.up : node && !configured && !configError ? node.net_total_up ?? 0 : null
  const down = ready || partial ? snapshot!.down : node && !configured && !configError ? node.net_total_down ?? 0 : null
  const available = valid(up) && valid(down)
  const mode = node?.traffic_limit_type
  const used = available ? trafficByMode(up, down, mode) : null
  const limit = node?.traffic_limit ?? 0
  const limited = Number.isFinite(limit) && limit > 0
  const percentage = available && !partial && used !== null && limited ? Math.min(100, Math.max(0, used / limit * 100)) : null
  const remaining = ready && used !== null && limited ? Math.max(0, limit - used) : null
  const basis = ready ? 'billing-cycle' : partial ? 'billing-cycle-partial' : available && !configured ? 'machine-cumulative' : 'unavailable'
  const label = configError ? '数据不足' : !node ? '读取中' : !configured ? available ? '累计流量' : '数据不足' : snapshot?.status === 'loading' || !snapshot ? '读取中' : ready ? '本周期已用' : partial ? '已记录（不完整）' : '数据不足'
  const guardOutboundOnly = snapshot?.source === 'node-traffic-guard' && mode === 'up'
  return { configured, ready, available, basis, up: available ? up : null, down: available && !guardOutboundOnly ? down : null, used, percentage, remaining, label }
}
