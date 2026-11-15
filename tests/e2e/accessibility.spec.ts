import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.describe('Katlux Accessibility (WAI-ARIA & WCAG 2.1 AA) Audits', () => {
  const corePages = [
    { path: '/', name: 'Homepage' },
    { path: '/components/button', name: 'Button Component' },
    { path: '/components/tabs', name: 'Tabs Component' },
    { path: '/components/combobox', name: 'Combobox Component' },
    { path: '/components/modal', name: 'Modal Component' },
    { path: '/components/contextmenu', name: 'Context Menu Component' },
    { path: '/components/layout', name: 'Layout Container' },
  ]

  for (const pageInfo of corePages) {
    test(`should have zero critical or serious accessibility violations on ${pageInfo.name}`, async ({ page }) => {
      await page.goto(pageInfo.path)
      await page.waitForLoadState('domcontentloaded')

      const scanResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()

      const blockingViolations = scanResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      )

      expect(
        blockingViolations.map((v) => ({
          id: v.id,
          impact: v.impact,
          description: v.description,
          nodes: v.nodes.length
        }))
      ).toEqual([])
    })
  }
})
