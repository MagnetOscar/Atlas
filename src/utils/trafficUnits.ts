import type { ByteDecimalsConfig } from '@/utils/helper'

// SI byte units for network traffic. Stored counters and quota bytes never change.
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const
const DEFAULTS: Required<ByteDecimalsConfig> = { B: 0, KB: 0, MB: 1, GB: 1, TB: 2 }
export const BYTES_PER_GB = 1000 ** 3
export const BYTES_PER_TB = 1000 ** 4

export function formatTrafficBytesSplit(bytes: number, config?: ByteDecimalsConfig): { value: string, unit: string } {
  if (!Number.isFinite(bytes) || bytes < 0)
    return { value: '—', unit: 'B' }
  const precision = { ...DEFAULTS, ...config }
  const digits = (index: number) => precision[index >= 4 ? 'TB' : UNITS[index] as keyof ByteDecimalsConfig]
  let index = bytes === 0 ? 0 : Math.min(UNITS.length - 1, Math.floor(Math.log(bytes) / Math.log(1000)))
  index = Math.max(0, index)
  while (index < UNITS.length - 1 && digits(index) === -1)
    index++
  let decimals = digits(index) === -1 ? 1 : digits(index)
  let value = bytes / 1000 ** index
  // Rounding at a unit boundary must not produce labels such as 1000 GB.
  if (index < UNITS.length - 1 && Number(value.toFixed(decimals)) >= 1000) {
    index++
    while (index < UNITS.length - 1 && digits(index) === -1)
      index++
    decimals = digits(index) === -1 ? 1 : digits(index)
    value = bytes / 1000 ** index
  }
  return { value: value.toFixed(decimals), unit: UNITS[index]! }
}

export function formatTrafficBytesWithConfig(bytes: number, config?: ByteDecimalsConfig): string {
  const result = formatTrafficBytesSplit(bytes, config)
  return `${result.value} ${result.unit}`
}

export function formatTrafficQuota(bytes: number, config?: ByteDecimalsConfig): string {
  const precision = { ...DEFAULTS, ...config }
  if (precision.GB >= 0)
    precision.GB = Math.max(2, precision.GB)
  return formatTrafficBytesWithConfig(bytes, precision)
}

export function formatTrafficBytes(bytes: number, decimals = 1): string {
  return formatTrafficBytesWithConfig(bytes, { B: decimals, KB: decimals, MB: decimals, GB: decimals, TB: decimals })
}

export function formatTrafficBytesPerSecondSplit(bytes: number, config?: ByteDecimalsConfig): { value: string, unit: string } {
  const result = formatTrafficBytesSplit(bytes, config)
  return { value: result.value, unit: `${result.unit}/s` }
}

export function formatTrafficBytesPerSecondWithConfig(bytes: number, config?: ByteDecimalsConfig): string {
  const result = formatTrafficBytesPerSecondSplit(bytes, config)
  return `${result.value} ${result.unit}`
}
