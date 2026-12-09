export type PingAddressFamily = 'ipv4' | 'ipv6' | 'unknown'

export interface PingAddressMetadata {
  name?: string
  family?: number | string
  target?: string
}
const IPV4_LITERAL = /^\d{1,3}(?:\.\d{1,3}){3}$/
const IPV4_NAME = /(?:^|[^a-z0-9])(?:ipv4|v4)(?=$|[^a-z0-9])/i
const IPV6_NAME = /(?:^|[^a-z0-9])(?:ipv6|v6)(?=$|[^a-z0-9])/i

/** Use explicit metadata first; legacy names are only a bounded fallback. No DNS requests. */
export function pingAddressFamily(task: PingAddressMetadata): PingAddressFamily {
  const family = String(task.family ?? '').toLowerCase()
  if (['4', 'v4', 'ipv4'].includes(family))
    return 'ipv4'
  if (['6', 'v6', 'ipv6'].includes(family))
    return 'ipv6'
  const target = typeof task.target === 'string' ? task.target.trim() : ''
  if (IPV4_LITERAL.test(target) && target.split('.').every(n => Number(n) <= 255))
    return 'ipv4'
  if (target.includes(':')) {
    try {
      const host = new URL(`http://${target.startsWith('[') ? target : `[${target}]`}`).hostname
      if (host.startsWith('['))
        return 'ipv6'
    }
    catch { /* A hostname or invalid literal is not evidence of its address family. */ }
  }
  const name = task.name ?? ''
  const v4 = IPV4_NAME.test(name)
  const v6 = IPV6_NAME.test(name)
  return v4 === v6 ? 'unknown' : v4 ? 'ipv4' : 'ipv6'
}
