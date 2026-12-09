import { expect, test } from '@playwright/test'
import { installKomariFixture } from './fixtures/komari'

test('homepage keeps IPv4 loss separate, exposes IPv6 in existing titles and leaves detail tasks intact', async ({ page }) => {
  await installKomariFixture(page, { hideEarth: true, themeSettings: { rpcTransportMode: 'http' } })
  const tasks = [{ id: 71, name: '电信 v4', interval: 60, loss: 0 }, { id: 72, name: '电信 v6', interval: 60, loss: 100 }]
  await page.route('**/api/rpc2', async (route) => {
    const req = route.request().postDataJSON()
    let value: unknown
    if (req.method === 'public:getPingMetricStats')
      value = { stats: [] }
    else if (req.method === 'public:queryMetrics' && req.params?.metric_keys?.some((k: string) => k.startsWith('ping.')))
      value = { series: [] }
    else if (req.method === 'public:getPublicPingTasks')
      value = tasks
    else if (req.method === 'common:getRecords' && req.params?.type === 'ping')
      value = { tasks, records: tasks.map(t => ({ client: req.params.uuid, task_id: t.id, time: '2026-07-25T11:59:00Z', value: t.id === 71 ? 174 : -1 })) }
    else
      return route.fallback()
    return route.fulfill({ json: { jsonrpc: '2.0', id: req.id, result: value } })
  })
  await page.goto('/')
  const row = page.locator('[data-carrier-ping="telecom-loss"]').first()
  await expect(row).toContainText('0.0%')
  await expect(row).toHaveAttribute('title', /IPv4: 174 ms \/ 0.0%[\s\S]*IPv6: -- \/ 100.0%/)
})
