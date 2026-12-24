import { expect, test } from '@playwright/test'
import { abrir, listo, TODAS } from './comun'

test('arrastrar con las tres capas: mediana de cuadro < 16,7 ms', async ({ page }) => {
  await abrir(page, {}, { capas: TODAS })
  const caja = (await page.getByRole('slider').boundingBox())!
  await page.mouse.move(caja.x + 60, caja.y + 20)
  await page.mouse.down()
  // Solo cuentan los cuadros en los que la rueda cambió.
  await page.evaluate(() => {
    const w = window as unknown as { cuadros: number[]; seguir: boolean }
    w.cuadros = []
    w.seguir = true
    let previo = performance.now()
    let lon = ''
    requestAnimationFrame(function f() {
      const t = performance.now()
      const l = document.querySelector('[data-astro="t:luna"]')!.getAttribute('data-lon')!
      if (l !== lon) w.cuadros.push(t - previo)
      lon = l
      previo = t
      if (w.seguir) requestAnimationFrame(f)
    })
  })
  const fin = Date.now() + 5000
  for (let i = 0; Date.now() < fin; i++) await page.mouse.move(caja.x + 60 + (i * 3) % (caja.width - 120), caja.y + 20)
  await page.mouse.up()
  const c = await page.evaluate(() => {
    const w = window as unknown as { cuadros: number[]; seguir: boolean }
    w.seguir = false
    return w.cuadros.slice(1).sort((a, b) => a - b)
  })
  const q = (p: number) => c[Math.floor(c.length * p)]!
  console.log(`cuadros: ${c.length}, mediana ${q(0.5).toFixed(1)} ms, p95 ${q(0.95).toFixed(1)} ms`)
  expect(c.length).toBeGreaterThan(100)
  expect(q(0.5)).toBeLessThan(16.7)
})

test('línea de tiempo de 1 año, de Júpiter a Plutón: < 1 s y sin bloquear', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { largas: number[] }
    w.largas = []
    new PerformanceObserver((l) => w.largas.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask' })
  })
  await abrir(page)
  const medidas = () => page.evaluate(() => performance.getEntriesByName('linea-de-tiempo').map((e) => e.duration))
  const primera = (await medidas()).at(-1)!
  // Otra fecha de inicio: posiciones sin calcular, con la app ya cargada.
  await page.getByLabel('Fecha del tránsito').fill('2040-01-01')
  await page.evaluate(() => { (window as unknown as { largas: number[] }).largas = [] })
  await page.getByRole('button', { name: 'Empezar en la fecha de la rueda' }).click()
  await expect(page.locator('.grafico')).toHaveAttribute('data-desde', String(Date.parse('2040-01-01T05:00Z')))
  await listo(page)
  const segunda = (await medidas()).at(-1)!
  const largas = await page.evaluate(() => (window as unknown as { largas: number[] }).largas)
  console.log(`al abrir ${primera.toFixed(0)} ms, rango nuevo ${segunda.toFixed(0)} ms, tareas largas: ${largas.map((x) => x.toFixed(0)).join(', ') || 'ninguna'}`)
  expect(primera).toBeLessThan(1000)
  expect(segunda).toBeLessThan(1000)
  expect(Math.max(0, ...largas)).toBeLessThan(100)
})
