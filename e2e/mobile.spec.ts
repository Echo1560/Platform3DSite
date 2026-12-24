import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const sections: { id: string; label: string; title: string }[] = JSON.parse(
  readFileSync(new URL('../src/content/sections.json', import.meta.url), 'utf8'),
)

test('mobile: scene loads, touch controls show and every section is reachable', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.touch, [class*="touch"]').first()).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Secciones' })
  for (const s of sections) {
    await nav.getByRole('button', { name: s.label, exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'Contenido de la sección' }).getByRole('heading', { name: s.title })).toBeVisible({ timeout: 30_000 })
  }
  expect(errors).toEqual([])
})
