import { expect, test } from '@playwright/test'
import { formatBytesWithConfig } from '../../src/utils/helper'
import { formatTrafficBytesPerSecondSplit, formatTrafficBytesPerSecondWithConfig, formatTrafficBytesSplit, formatTrafficBytesWithConfig, formatTrafficQuota } from '../../src/utils/trafficUnits'

test('quota precision preserves exact binary entitlements displayed as decimal traffic', () => {
  const config = Object.freeze({ GB: 1, TB: 2 })
  expect(formatTrafficQuota(200 * 1024 ** 3, config)).toBe('214.75 GB')
  expect(formatTrafficQuota(1200 * 1000 ** 3, config)).toBe('1.20 TB')
  expect(formatTrafficQuota(200 * 1024 ** 3, { GB: -1, TB: 4 })).toBe('0.2147 TB')
  expect(config).toEqual({ GB: 1, TB: 2 })
})

test('network SI labels correspond to powers of 1000 at every unit boundary', () => {
  for (const [bytes, expected] of [[0, '0 B'], [999, '999 B'], [1000, '1 KB'], [1000 ** 2, '1.0 MB'], [1000 ** 3, '1.0 GB'], [1000 ** 4, '1.00 TB'], [1000 ** 5, '1.00 PB']] as const)
    expect(formatTrafficBytesWithConfig(bytes)).toBe(expected)
  expect(formatTrafficBytesWithConfig(1200 * 1000 ** 3)).toBe('1.20 TB')
  expect(formatTrafficBytesWithConfig(2000 * 1000 ** 3)).toBe('2.00 TB')
  expect(formatTrafficBytesWithConfig(200 * 1000 ** 3)).toBe('200.0 GB')
  expect(formatTrafficBytesWithConfig(10 * 1000 ** 4)).toBe('10.00 TB')
})

test('conversion never reinterprets provider GiB counters or silently changes quota bytes', () => {
  const config = Object.freeze({ GB: 2, TB: 3 })
  expect(formatTrafficBytesWithConfig(200 * 1024 ** 3, config)).toBe('214.75 GB')
  expect(formatTrafficBytesWithConfig(2000 * 1024 ** 3, config)).toBe('2.147 TB')
  expect(formatTrafficBytesWithConfig(10 * 1024 ** 4, config)).toBe('10.995 TB')
  expect(config).toEqual({ GB: 2, TB: 3 })
  // Unrelated physical-resource formatting retains the published behavior.
  expect(formatBytesWithConfig(1024 ** 3)).toBe('1.0 GB')
})

test('network byte rates use the same SI conversion and do not convert bytes to bits', () => {
  expect(formatTrafficBytesPerSecondSplit(125000000)).toEqual({ value: '125.0', unit: 'MB/s' })
  expect(formatTrafficBytesPerSecondWithConfig(1000000)).toBe('1.0 MB/s')
  expect(formatTrafficBytesPerSecondWithConfig(0, { B: -1 })).toBe('0 KB/s')
})

test('rounded boundaries, disabled units and invalid measurements remain explicit', () => {
  expect(formatTrafficBytesWithConfig(999999999, { GB: 1 })).toBe('1.0 GB')
  expect(formatTrafficBytesWithConfig(999999999999, { GB: 1 })).toBe('1.00 TB')
  expect(formatTrafficBytesWithConfig(1200000000, { GB: -1, TB: 4 })).toBe('0.0012 TB')
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY])
    expect(formatTrafficBytesSplit(bad)).toEqual({ value: '—', unit: 'B' })
})
