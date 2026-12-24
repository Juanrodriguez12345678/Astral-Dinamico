import { test } from '@playwright/test'
import { abrir, TODAS } from './comun'

// Capturas para la revisión visual, en capturas.
for (const tema of ['oscuro', 'claro']) {
  for (const [ancho, alto] of [[1280, 800], [1920, 1080]] as const) {
    for (const [nombre, inicioTransito, capas] of [
      ['normal', '2027-04-12T00:00', { tn: true, tt: false, nn: false }], ['amontonada', '2000-05-04T08:00', TODAS],
    ] as const) {
      test(`captura ${tema} ${ancho} ${nombre}`, async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: alto })
        await abrir(page, { inicioTransito }, { tema, capas })
        await page.screenshot({ path: `capturas/${nombre}-${tema}-${ancho}.png`, fullPage: true })
      })
    }
  }
}

test('capturas de otros estados', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Ciudad' }).pressSequentially('santiago')
  await page.getByRole('option').nth(5).waitFor()
  await page.screenshot({ path: 'capturas/crear.png' })
})
test('capturas de tableta, ajustes, perfiles y foco', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1100 })
  await abrir(page, { inicioTransito: '2027-04-12T00:00' })
  await page.screenshot({ path: 'capturas/tableta.png', fullPage: true })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.screenshot({ path: 'capturas/ajustes.png' })
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await page.getByRole('button', { name: 'Perfiles' }).click()
  await page.screenshot({ path: 'capturas/perfiles.png' })
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await page.locator('[data-astro="t:saturno"]').click()
  await page.locator('.rueda').screenshot({ path: 'capturas/foco.png' })
})
