import { expect, test } from '@playwright/test'
import { buildEarthArcs } from '../../src/utils/earthArcs'
import { parseNodeDisplayTags } from '../../src/utils/nodeDisplayTags'
import { getNodeGlobeLocation } from '../../src/utils/nodeGlobeLocation'
import { getNodeUpstreamRefs } from '../../src/utils/nodeTopology'
import { parseTags } from '../../src/utils/tagHelper'

test('display tags retain semicolon parsing, color and special-character text', () => {
  const tags = ' ; 普通<jade> ; A&B <img src=x onerror=alert(1)> ; 很长'.concat('标签'.repeat(100), '; ;')
  const parsed = parseNodeDisplayTags(tags)
  expect(parsed).toEqual(parseTags(tags))
  expect(parsed[0]).toMatchObject({ text: '普通', color: 'jade' })
  expect(parsed[1]!.text).toContain('<img')
  expect(parsed[2]!.text.length).toBeGreaterThan(100)
})

for (const tags of [undefined, '', '  ; ;  ', '<jade>']) {
  test(`empty tags do not produce pills: ${String(tags)}`, () => {
    expect(parseNodeDisplayTags(tags)).toEqual([])
  })
}

test('internal metadata is filtered only for display; topology/source survive', () => {
  const tags = 'upstream:Relay;parent=Other;上游：上游节点;父节点 : Fourth;route:internal;return-route=x;transit-route：a;enhanced-route:b;用户<red>;router;Upstream friendly'
  expect(parseNodeDisplayTags(tags).map(tag => tag.text)).toEqual(['用户', 'router', 'Upstream friendly'])
  expect(getNodeUpstreamRefs({ tags })).toEqual(['Relay', 'Other', '上游节点', 'Fourth'])
  expect(parseTags(tags)).toHaveLength(11)
  expect(tags).toContain('route:internal')
})

test('globe settings accept valid coordinates and stay out of display tags', () => {
  const tags = 'public<jade>;globe-location:37.3382|-121.8863|San Jose|hub'
  expect(getNodeGlobeLocation(tags)).toEqual({ coord: [37.3382, -121.8863], city: 'San Jose', hub: true })
  expect(parseNodeDisplayTags(tags).map(tag => tag.text)).toEqual(['public'])
  expect(getNodeGlobeLocation('globe-location:0|0|Origin')).toEqual({ coord: [0, 0], city: 'Origin', hub: false })
  for (const invalid of ['91|0|City', '0|181|City', '0|-Infinity|City', '|0|City', '0|0|', '0|0|City|unknown'])
    expect(getNodeGlobeLocation(`globe-location:${invalid}`)).toBeNull()
})

test('automatic and persistent arcs prefer the configured hub even outside the selected group', () => {
  const hub = { id: 'san-jose', code: 'US', coord: [37.3382, -121.8863] as [number, number], label: 'San Jose', servers: 1, onlineServers: 1 }
  const largerCluster = { id: 'ashburn', code: 'US', coord: [39.0438, -77.4874] as [number, number], label: 'Ashburn', servers: 3, onlineServers: 3 }
  const nodeLocations = new Map([['hub', { uuid: 'hub', clusterId: hub.id, coord: hub.coord, hub: true }]])
  const expected = [{ id: 'auto:ashburn->san-jose', source: 'auto', from: largerCluster.coord, to: hub.coord }]
  expect(buildEarthArcs('auto', [hub, largerCluster], [], nodeLocations)).toEqual(expected)
  expect(buildEarthArcs('persistent', [largerCluster], [], nodeLocations)).toEqual(expected)
  expect(buildEarthArcs('auto', [hub, largerCluster], [], new Map())[0]?.to).toEqual(largerCluster.coord)
  expect(buildEarthArcs('off', [hub, largerCluster], [], nodeLocations)).toEqual([])
})
