import { expect, test } from '@playwright/test'
import { installKomariFixture } from './fixtures/komari'

const scenarios = [
  { name: 'mobile-320-mini', width: 320, height: 844, size: 'mini' },
  { name: 'mobile-390-compact', width: 390, height: 844, size: 'compact' },
  { name: 'mobile-430-large', width: 430, height: 932, size: 'large' },
  { name: 'desktop-1440-compact', width: 1440, height: 900, size: 'compact' },
] as const

for (const scenario of scenarios) {
  for (const style of ['方块', '波浪线']) {
    for (const intrinsicButton of [false, true]) {
      test(`carrier histories fill both panels ${scenario.name} ${style} intrinsic-button=${intrinsicButton}`, async ({ page }, info) => {
        await page.setViewportSize({ width: scenario.width, height: scenario.height })
        await installKomariFixture(page, { hideEarth: true, nodeCardSize: scenario.size, multipleTelecomTasks: true, themeSettings: { pingDisplayStyle: style } })
        await page.goto('/')
        if (intrinsicButton)
          await page.addStyleTag({ content: '[data-node-ping-bars] { align-items: flex-start; }' })
        const card = page.getByRole('button', { name: '查看节点 主控-洛杉矶 详情', exact: true })
        await expect(card).toBeVisible()
        const panels = card.locator('[data-node-ping-bars]')
        await expect(panels).toHaveCount(2)
        for (const kind of ['latency', 'loss']) {
          const panel = card.locator(`[data-node-ping-bars="${kind}"]`)
          await expect(panel.locator('[data-carrier-ping]')).toHaveCount(3)
          await expect.poll(async () => panel.evaluate((element) => {
            const box = element.getBoundingClientRect()
            const css = getComputedStyle(element)
            const left = box.left + Number.parseFloat(css.paddingLeft) + Number.parseFloat(css.borderLeftWidth)
            const right = box.right - Number.parseFloat(css.paddingRight) - Number.parseFloat(css.borderRightWidth)
            const containers = [...element.children, ...element.querySelectorAll('[data-carrier-ping]')]
            const history = Array.from(element.querySelectorAll('[data-carrier-ping]'), row => row.lastElementChild!)
            return [...containers, ...history].every((child) => {
              const rect = child.getBoundingClientRect()
              return Math.abs(rect.left - left) <= 1 && Math.abs(rect.right - right) <= 1
            })
          })).toBe(true)
        }
        expect(await page.locator('html').evaluate(element => element.scrollWidth)).toBe(scenario.width)
        if (scenario.name === 'mobile-390-compact' && style === '方块') {
          const screenshot = info.outputPath('carrier-panels-mobile.png')
          await card.screenshot({ path: screenshot, animations: 'disabled' })
          await info.attach('carrier panels mobile', { path: screenshot, contentType: 'image/png' })
        }
      })
    }
  }
}
