import { defineConfig } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  testMatch: ['mobile-ping-width.spec.ts', 'node-tags-return-routes.spec.ts'],
  outputDir: 'test-results/mobile-webkit',
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
})
