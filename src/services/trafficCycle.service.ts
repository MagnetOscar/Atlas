import type { ShallowRef } from 'vue'
import type { ResetSchedule } from '@/utils/resetSchedule'
import type { TrafficCycleSnapshot } from '@/utils/trafficCycle'
import { shallowRef } from 'vue'
import { getAuthSession } from '@/services/auth.service'
import { SharedCache } from '@/services/cache.service'
import { requestManager } from '@/services/request.service'
import { collectorQuotaSnapshot } from '@/utils/collectorQuota'
import { providerEgressSnapshot } from '@/utils/providerEgress'
import { validSchedule } from '@/utils/resetSchedule'
import { getSharedRpc } from '@/utils/rpc'
import { combineTrafficSnapshots, isNodeUUID, resolveTrafficMetrics, TRAFFIC_METRICS, TRAFFIC_TIME_ZONE, trafficPeriod, trafficQueryRanges, trafficSnapshot } from '@/utils/trafficCycle'

interface Entry { value: ShallowRef<TrafficCycleSnapshot>, refs: number, timer?: ReturnType<typeof setInterval>, requestKey?: string, refreshing: boolean }
const entries = new Map<string, Entry>()
const REFRESH_MS = 30000
const closedRanges = new SharedCache<TrafficCycleSnapshot>({ maxSize: 500, ttl: 3600000 })

export function subscribeTrafficCycle(uuid: string, resetDay: number | ResetSchedule): { snapshot: ShallowRef<TrafficCycleSnapshot>, release: () => void } {
  const schedule = typeof resetDay === 'number' ? { resetDay, timeZone: TRAFFIC_TIME_ZONE, hour: 0, minute: 0 } : resetDay
  if (!isNodeUUID(uuid) || !validSchedule(schedule))
    throw new Error('无效的节点或重置日')
  const admin = getAuthSession().authenticated
  const providerEgress = schedule.quotaSource === 'gcp-standard-egress'
  const collectorSource = schedule.quotaSource === 'oci-billed-egress' || schedule.quotaSource === 'node-traffic-guard' ? schedule.quotaSource : undefined
  const key = `${admin ? 'admin' : 'public'}:${uuid}:${schedule.resetDay}:${schedule.timeZone}:${schedule.hour}:${schedule.minute}:${schedule.second ?? 0}:${collectorSource ?? providerEgress}`
  let entry = entries.get(key)
  if (!entry) {
    const now = Date.now()
    entry = { value: shallowRef(trafficSnapshot('loading', trafficPeriod(schedule, now), now, '正在读取周期历史')), refs: 0, refreshing: false }
    entries.set(key, entry)
  }
  const state = entry
  async function refresh() {
    if (!state.refs || state.refreshing || getAuthSession().authenticated !== admin)
      return
    state.refreshing = true
    const now = Date.now()
    const period = trafficPeriod(schedule, now)
    // This key includes identity, permission scope, calendar boundary and query
    // end. No node can reuse another node's baseline or reset its ledger.
    const end = Math.min(now, period.end)
    const requestKey = `traffic-cycle:${key}:${period.start}:${end}`
    state.requestKey = requestKey
    if (state.value.value.period.start !== period.start)
      state.value.value = trafficSnapshot('loading', period, now, '正在读取新周期历史')
    try {
      if (providerEgress || collectorSource) {
        const filename = providerEgress ? `atlas-egress-${uuid}.json` : `atlas-quota-${uuid}.json`
        const sample = await requestManager.run(requestKey, async (signal) => {
          const response = await fetch(`/assets/${filename}`, { signal, cache: 'no-store', credentials: 'same-origin' })
          if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
            return null
          return response.json() as Promise<unknown>
        }, { retryAttempts: 0, timeout: 5000 })
        if (state.refs && getAuthSession().authenticated === admin)
          state.value.value = collectorSource ? collectorQuotaSnapshot(sample, collectorSource, uuid, period, now) : providerEgressSnapshot(sample, uuid, period, now)
        return
      }
      const parts = await requestManager.run(requestKey, signal => Promise.all(trafficQueryRanges(period, end).map(async (range) => {
        const rangeKey = `${key}:${period.start}:${range.start}:${range.end}:${range.maxPoints}`
        const cacheable = range.end <= now - 2 * 3600000
        const cached = cacheable ? closedRanges.get(rangeKey) : undefined
        if (cached)
          return cached
        const result = await getSharedRpc().getClient().call('public:queryMetrics', {
          entity_id: uuid,
          metric_keys: [...TRAFFIC_METRICS],
          start: new Date(range.start - 3600000).toISOString(),
          // Native timestamp queries can include their end; exclude the endpoint
          // explicitly rather than counting the same boundary in both periods.
          end: new Date(range.end - 1).toISOString(),
          aggregation_by_metric: { 'traffic.up': 'sum', 'traffic.down': 'sum', 'net.total.up': 'last', 'net.total.down': 'last' },
          max_points: range.maxPoints,
          fill_empty: false,
        }, signal)
        const snapshot = resolveTrafficMetrics(result, uuid, { start: range.start, end: range.end }, range.end)
        if (cacheable && (snapshot.status === 'ready' || snapshot.status === 'partial'))
          closedRanges.set(rangeKey, snapshot)
        return snapshot
      })), { retryAttempts: 0, timeout: 20000 })
      if (state.refs && getAuthSession().authenticated === admin)
        state.value.value = combineTrafficSnapshots(parts, period, end)
    }
    catch {
      if (state.refs && getAuthSession().authenticated === admin) {
        if (collectorSource)
          state.value.value = collectorQuotaSnapshot(null, collectorSource, uuid, period, now)
        else if (providerEgress)
          state.value.value = providerEgressSnapshot(null, uuid, period, now)
        else
          state.value.value = trafficSnapshot('error', period, now, '无法读取原生流量历史；未用累计量冒充周期配额')
      }
    }
    finally {
      state.refreshing = false
    }
  }
  state.refs++
  if (state.refs === 1) {
    void refresh()
    state.timer = setInterval(() => void refresh(), REFRESH_MS)
  }
  let released = false
  return {
    snapshot: state.value,
    release() {
      if (released)
        return
      released = true
      state.refs--
      if (!state.refs) {
        clearInterval(state.timer)
        if (state.requestKey)
          requestManager.abort(state.requestKey)
        entries.delete(key)
      }
    },
  }
}
