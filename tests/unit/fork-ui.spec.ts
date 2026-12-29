import { Buffer } from 'node:buffer'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { BASELINE, BRAND_RENAMES, digest, headerLayout, presentation, protectedContent, RESET_EDITOR } from '../feasibility/fork-ui-contract.mjs'

const root = resolve(import.meta.dirname, '../..')
const homeConnectionContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-connection-ui.json'), 'utf8')) as { presentation: string }
const homeRouteContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-route-ui-0.0.3.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const qualityContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-route-ui-0.0.4.json'), 'utf8')) as { components: Record<string, string> }
const homeUi005Contract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-ui-0.0.5.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const globeContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-ui-0.0.6.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const pulseContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-ui-0.0.7.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const billingContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-billing-ui-20261119.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const trafficDataContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/traffic-data-20261120.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const routeSpacingContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-ui-0.0.9.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const mobileWidthContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/home-ui-0.0.12.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string>, allowedStyle: string }
const trafficUnitsContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/traffic-units-20261229.json'), 'utf8')) as { files: Record<string, { beforeSHA256: string, afterSHA256: string }>, nodeCardReverseEdits: Array<{ before: string, after: string }> }
const providerEgressContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/provider-egress-ui.json'), 'utf8')) as { path: string, afterSHA256: string, edits: Array<{ before: string, after: string }> }
const providerQuotaLabelContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/provider-quota-label-ui.json'), 'utf8')) as { afterSHA256: string, before: string, after: string }
const globeLocationContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/globe-location-ui-20261229.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string> }
const quotaPrecisionContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/quota-precision-ui-20261229.json'), 'utf8')) as { files: Record<string, { beforeSHA256: string, afterSHA256: string, edits: Array<{ before: string, after: string, count: number }> }> }
function beforeQuotaPrecision(path: string, source: string): string {
  let value = source.replaceAll('\r\n', '\n')
  const record = quotaPrecisionContract.files[path]
  if (!record)
    return value
  expect(digest(value), path).toBe(record.afterSHA256)
  for (const edit of [...record.edits].reverse()) {
    expect(value.split(edit.after)).toHaveLength(edit.count + 1)
    value = value.replaceAll(edit.after, edit.before)
  }
  expect(digest(value), path).toBe(record.beforeSHA256)
  return value
}
function beforeTrafficUnitFix(source: string): string {
  let value = beforeQuotaPrecision('src/components/NodeCard.vue', source)
  for (const edit of [...trafficUnitsContract.nodeCardReverseEdits].reverse()) {
    expect(value.split(edit.after)).toHaveLength(2)
    value = value.replace(edit.after, edit.before)
  }
  return value
}
function beforeMobileWidthFix(source: string): string {
  return beforeTrafficUnitFix(source).replace(mobileWidthContract.allowedStyle, '')
}
const homeUiContract = {
  components: { ...homeUi005Contract.components, ...globeContract.components, ...pulseContract.components, ...billingContract.components, ...routeSpacingContract.components, ...mobileWidthContract.components },
  protectedFiles: { ...homeUi005Contract.protectedFiles, ...globeContract.protectedFiles, ...pulseContract.protectedFiles, ...billingContract.protectedFiles, ...routeSpacingContract.protectedFiles, ...trafficDataContract.protectedFiles, ...mobileWidthContract.protectedFiles, ...globeLocationContract.protectedFiles },
}

test('city marker restoration is limited to globe location data and automatic arc endpoints', () => {
  expect(globeLocationContract.components).toEqual({})
  expect(Object.keys(globeLocationContract.protectedFiles).sort()).toEqual(['src/composables/useNodeGeoClusters.ts', 'src/utils/earthArcs.ts'])
})

test('quota precision preserves all accepted component bytes outside the reviewed formatter calls', () => {
  expect(Object.keys(quotaPrecisionContract.files)).toHaveLength(4)
  for (const path of Object.keys(quotaPrecisionContract.files)) {
    const source = readFileSync(resolve(root, path), 'utf8')
    expect(presentation(source), path).toBe(presentation(beforeQuotaPrecision(path, source)))
  }
})

test('0.0.12 mobile width exception adds only the explicit carrier-panel child width rule', () => {
  const path = 'src/components/NodeCard.vue'
  expect(Object.keys(mobileWidthContract.components)).toEqual([path])
  expect(Object.keys(mobileWidthContract.protectedFiles)).toEqual([path])
  expect(mobileWidthContract.allowedStyle).toBe('\n.node-card [data-node-ping-bars] > div {\n  width: 100%;\n}\n')
  const source = beforeTrafficUnitFix(readFileSync(resolve(root, path), 'utf8'))
  expect(source.split(mobileWidthContract.allowedStyle)).toHaveLength(2)
  expect(digest(protectedContent(path, source.replace(mobileWidthContract.allowedStyle, '')))).toBe(trafficDataContract.protectedFiles[path])
})

test('traffic SI formatting changes preserve the exact published NodeCard after reversing only approved formatter edits', () => {
  const path = 'src/components/NodeCard.vue'
  const source = readFileSync(resolve(root, path), 'utf8').replaceAll('\r\n', '\n')
  expect(digest(beforeQuotaPrecision(path, source))).toBe(trafficUnitsContract.files[path]!.afterSHA256)
  expect(digest(beforeTrafficUnitFix(source))).toBe(trafficUnitsContract.files[path]!.beforeSHA256)
  expect(presentation(source)).toBe(presentation(beforeTrafficUnitFix(source)))
})

test('network SI formatting is limited to the explicitly reviewed display surfaces', () => {
  expect(Object.keys(trafficUnitsContract.files)).toHaveLength(14)
  for (const [path, record] of Object.entries(trafficUnitsContract.files)) {
    let source = beforeQuotaPrecision(path, readFileSync(resolve(root, path), 'utf8'))
    if (path === providerEgressContract.path) {
      expect(providerEgressContract.path).toBe('src/components/TrafficCycleRow.vue')
      expect(digest(source)).toBe(providerQuotaLabelContract.afterSHA256)
      expect(source.split(providerQuotaLabelContract.after)).toHaveLength(2)
      source = source.replace(providerQuotaLabelContract.after, providerQuotaLabelContract.before)
      expect(digest(source)).toBe(providerEgressContract.afterSHA256)
      for (const edit of providerEgressContract.edits) {
        expect(source.split(edit.after)).toHaveLength(2)
        source = source.replace(edit.after, edit.before)
      }
    }
    expect(digest(source), path).toBe(record.afterSHA256)
  }
})

test('0.0.9 UI exception covers only the return-route tile expanded spacing fix', () => {
  expect(Object.keys(routeSpacingContract.components)).toEqual(['src/components/NodeReturnRouteTile.vue'])
  expect(Object.keys(routeSpacingContract.protectedFiles)).toEqual([])
})

test('free billing exception preserves the accepted NodeCard layout and all other surfaces', () => {
  const path = 'src/components/NodeCard.vue'
  expect(Object.keys(billingContract.components)).toEqual([path])
  expect(Object.keys(billingContract.protectedFiles)).toEqual([path])
  expect(billingContract.components[path]).toBe(homeUi005Contract.components[path])
  expect(digest(protectedContent(path, beforeMobileWidthFix(readFileSync(resolve(root, path), 'utf8'))))).toBe(trafficDataContract.protectedFiles[path])
})

test('traffic data correction preserves every accepted element, style and visual attribute', () => {
  expect(Object.keys(trafficDataContract.protectedFiles)).toEqual(['src/components/NodeCard.vue'])
  for (const [path, expected] of Object.entries(trafficDataContract.components)) {
    const source = readFileSync(resolve(root, path), 'utf8')
    expect(presentation(path === 'src/components/NodeCard.vue' ? beforeMobileWidthFix(source) : source), path).toBe(expected)
  }
  expect(trafficDataContract.components['src/components/NodeCard.vue']).toBe(billingContract.components['src/components/NodeCard.vue'])
})

test('0.0.7 UI exception covers only the reviewed PR23 pulse timing', () => {
  const paths = ['src/components/NodeEarthRealisticGlobe.vue']
  expect(Object.keys(pulseContract.components)).toEqual(paths)
  expect(Object.keys(pulseContract.protectedFiles)).toEqual(paths)
})

test('0.0.6 UI exception covers only the two reviewed PR22 globe renderers', () => {
  const paths = ['src/components/NodeEarthCobeGlobe.vue', 'src/components/NodeEarthRealisticGlobe.vue']
  expect(Object.keys(globeContract.components).sort()).toEqual(paths)
  expect(Object.keys(globeContract.protectedFiles).sort()).toEqual(paths)
})
function withoutRouteTile(source: string): string {
  return source.replace(/<!-- Homepage return-route tile -->[\s\S]*?<!-- \/Homepage return-route tile -->/, '').replace('NodeReturnRoutes v-if="!appStore.returnRouteHomeTileEnabled"', 'NodeReturnRoutes')
}
function inheritedPresentation(path: string): string {
  const source = readFileSync(resolve(root, path), 'utf8')
  // The user explicitly authorized exactly one additional metric tile. Keep
  // the 0.0.2 contract unchanged for everything outside its marked subtree.
  return presentation(path === 'src/components/NodeCard.vue'
    ? withoutRouteTile(source).replace(/<!-- TCP\/UDP connection counts -->[\s\S]*?<!-- \/TCP\/UDP connection counts -->/, '')
    : source)
}
const displayContract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/display-ui-0.0.2.json'), 'utf8')) as { components: Record<string, string>, protectedFiles: Record<string, string>, headerLayout: string }
const contract = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/fork-ui-contract.json'), 'utf8')) as {
  baseline: string
  configurationReference: string
  components: Record<string, string>
  protectedFiles: Record<string, string>
  headerLayout: string
  financeDialogPresentation: string
}

test('fork UI contract is bound to the immutable original source', () => {
  expect(contract.baseline).toBe(BASELINE)
  expect(contract.configurationReference).toBe(RESET_EDITOR)
  const files = readdirSync(resolve(root, 'src'), { recursive: true }).map(String).filter(path => path.endsWith('.vue')).map(path => `src/${path.replaceAll('\\', '/')}`).sort()
  expect(files).toEqual([...new Set([...Object.keys(contract.components).map(path => BRAND_RENAMES[path as keyof typeof BRAND_RENAMES] ?? path), ...Object.keys(displayContract.components), ...Object.keys(homeRouteContract.components)])].sort())
})

for (const [path, expected] of Object.entries(contract.components)) {
  test(`inherited element layout, visual attributes and styles: ${path}`, () => {
    const currentPath = BRAND_RENAMES[path as keyof typeof BRAND_RENAMES] ?? path
    // The 2026-11-18 PR #20 UI revision covers the listed components in
    // home-ui-0.0.5.json; all other inherited presentation remains pinned.
    const accepted = homeUiContract.components[currentPath]
      ?? displayContract.components[currentPath]
      ?? (path === 'src/components/FinanceDetailsDialog.vue' ? contract.financeDialogPresentation : expected)
    const actual = homeUiContract.components[currentPath]
      ? presentation(readFileSync(resolve(root, currentPath), 'utf8'))
      : inheritedPresentation(currentPath)
    expect(actual).toBe(accepted)
  })
}

test('header layout helpers exactly match the inherited grid and dimensions', () => {
  expect(headerLayout(readFileSync(resolve(root, 'src/components/NodeGeneralCards.vue'), 'utf8'))).toBe(displayContract.headerLayout)
})

test('fork globe/map sources, image assets, styles, defaults and screenshot references stay unchanged', () => {
  for (const [path, expected] of Object.entries(contract.protectedFiles)) {
    let value = readFileSync(resolve(root, path))
    if (path === 'komari-theme.json') {
      const manifest = JSON.parse(value.toString())
      expect(manifest.configuration.data.filter((f: { key?: string }) => f.key === 'returnRouteHomeTileEnabled')).toHaveLength(1)
      manifest.configuration.data = manifest.configuration.data.filter((f: { key?: string }) => f.key !== 'returnRouteHomeTileEnabled')
      value = Buffer.from(JSON.stringify(manifest))
    }
    if (path === 'src/stores/app.ts')
      value = Buffer.from(value.toString().replace(/^.*const returnRouteHomeTileEnabled = .*\r?\n/m, '').replace(/^ {4}returnRouteHomeTileEnabled,\r?\n/m, ''))
    if (path === 'src/components/NodeCard.vue')
      value = Buffer.from(beforeTrafficUnitFix(value.toString()))
    expect(digest(protectedContent(path, value)), path).toBe(homeUiContract.protectedFiles[path] ?? displayContract.protectedFiles[path] ?? expected)
  }
})

test('0.0.2 UI exceptions are limited to the requested display surfaces', () => {
  expect(Object.keys(displayContract.components).sort()).toEqual(['src/components/CarrierOrderEditor.vue', 'src/components/LoadChart.vue', 'src/components/NodeCard.vue', 'src/components/NodeGeneralCards.vue', 'src/components/NodePingListCell.vue', 'src/components/PingHistoryLine.vue', 'src/components/ThemeSettingsPanel.vue', 'src/views/InstanceDetail.vue'].sort())
  expect(Object.keys(displayContract.protectedFiles).sort()).toEqual(['komari-theme.json', 'src/stores/app.ts'])
  for (const [path, expected] of Object.entries(displayContract.components)) {
    const actual = homeUiContract.components[path]
      ? presentation(readFileSync(resolve(root, path), 'utf8'))
      : inheritedPresentation(path)
    expect(actual, path).toBe(homeUiContract.components[path] ?? expected)
  }
})

test('homepage connection tile is the sole newly authorized presentation subtree', () => {
  const source = readFileSync(resolve(root, 'src/components/NodeCard.vue'), 'utf8')
  expect(source.match(/<!-- TCP\/UDP connection counts -->/g)).toHaveLength(1)
  expect(source.match(/<!-- \/TCP\/UDP connection counts -->/g)).toHaveLength(1)
  expect(presentation(source)).toBe(homeUiContract.components['src/components/NodeCard.vue'] ?? homeConnectionContract.presentation)
})

test('0.0.3 surrounding UI stays fixed; only the authorized 0.0.4/0.0.5 panel and globe avoidance change', () => {
  expect(Object.keys(homeRouteContract.components).sort()).toEqual(['src/components/NodeCard.vue', 'src/components/NodeReturnRouteTile.vue'])
  expect(Object.keys(qualityContract.components).sort()).toEqual(['src/components/NodeCard.vue', 'src/components/NodeReturnRouteTile.vue'])
  for (const [path, hash] of Object.entries(homeRouteContract.components))
    expect(presentation(readFileSync(resolve(root, path), 'utf8'))).toBe(homeUiContract.components[path] ?? qualityContract.components[path] ?? hash)
  for (const [path, hash] of Object.entries(homeRouteContract.protectedFiles))
    expect(digest(protectedContent(path, readFileSync(resolve(root, path))))).toBe(hash)
})

test('the required source credit can only reuse the exact existing text style and target', () => {
  const original = '<template><p class="text-xs text-muted-foreground">{{ sourceLabels[source] }} {{ formatRateUpdatedAt() }}</p></template>'
  const credit = '<template><a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" class="text-xs text-muted-foreground">{{ sourceLabels[source] }} {{ formatRateUpdatedAt() }} Rates By Exchange Rate API</a></template>'
  expect(presentation(credit)).toBe(presentation(original))
  expect(presentation(credit.replace('text-xs', 'text-xl'))).not.toBe(presentation(original))
  expect(presentation(credit.replace('www.exchangerate-api.com', 'example.com'))).not.toBe(presentation(original))
})
