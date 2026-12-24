import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const sections: { id: string; label: string; title: string }[] = JSON.parse(
  readFileSync(new URL('../src/content/sections.json', import.meta.url), 'utf8'),
)

test.describe('3D mode', () => {
  test('reaches each section via the menu and shows its panel', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Secciones' })
    await expect(nav).toBeVisible()
    for (const s of sections) {
      await nav.getByRole('button', { name: s.label, exact: true }).click()
      await expect(page.getByRole('complementary', { name: 'Contenido de la sección' }).getByRole('heading', { name: s.title })).toBeVisible({ timeout: 30_000 })
    }
  })
})

test.describe('3D mode with keyboard', () => {
  test('still reaches sections after Space, with no console errors', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Secciones' })
    await expect(nav).toBeVisible()
    await page.keyboard.press('Space')
    for (const s of sections) {
      await nav.getByRole('button', { name: s.label, exact: true }).click()
      await expect(page.getByRole('complementary', { name: 'Contenido de la sección' }).getByRole('heading', { name: s.title })).toBeVisible({ timeout: 30_000 })
    }
    expect(errors).toEqual([])
  })
})

test.describe('2D fallback', () => {
  test.use({ reducedMotion: 'reduce' })

  test('renders every section as plain content with anchor links', async ({ page }) => {
    await page.goto('/')
    for (const s of sections) {
      await expect(page.getByRole('heading', { name: s.title, level: 1 })).toBeVisible()
      await expect(page.getByRole('link', { name: s.label, exact: true })).toHaveAttribute('href', `#${s.id}`)
    }
    await expect(page.locator('canvas')).toHaveCount(0)
  })

  test('offers a button to switch to the 3D version', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Ver versión 3D' }).click()
    await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
  })
})
