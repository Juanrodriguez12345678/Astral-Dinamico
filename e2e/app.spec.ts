import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { abrir, listo, PERFIL, TODAS } from './comun'

const fecha = (page: Page) => page.getByLabel('Fecha del tránsito')
const hora = (page: Page) => page.getByLabel('Hora del tránsito')
/** Texto de la lista y geometría de las líneas de una capa. */
const capa = (page: Page, c: string) => page.evaluate((x) => JSON.stringify([
  [...document.querySelectorAll(`[data-fila^="${x}:"]`)].map((e) => e.textContent),
  [...document.querySelectorAll(`[data-aspecto^="${x}:"]`)].map((e) => e.outerHTML).sort(),
]), c)

test('crear un perfil, recargar, exportar, borrar e importar', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Nombre').fill('Ana')
  await page.getByLabel('Fecha de nacimiento').fill('1986-01-01')
  await page.getByLabel('Hora', { exact: true }).fill('00:00:00')
  await page.getByRole('combobox', { name: 'Ciudad' }).pressSequentially('bogota')
  await page.getByRole('option', { name: /^Bogotá.*Colombia/ }).click()
  await expect(page.getByLabel('Zona horaria')).toHaveValue('America/Bogota')
  await expect(page.locator('.desfase')).toContainText('UTC−05:00')
  await expect(page.locator('.desfase')).toContainText('05:00:00')
  await page.getByRole('button', { name: 'Crear perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible()
  await expect(page.locator('[data-posicion="n:sol"]')).toContainText('10°28′42″')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible()

  await page.getByRole('button', { name: 'Perfiles' }).click()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar JSON' }).click()
  const json = readFileSync(await (await descarga).path(), 'utf8')
  const antes = await page.evaluate(() => localStorage.getItem('carta-astral:perfiles'))
  await page.getByRole('button', { name: 'Borrar Ana' }).click()
  await page.getByRole('button', { name: 'Borrar definitivamente' }).click()
  await expect(page.getByRole('button', { name: 'Crear perfil' })).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(json) })
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('carta-astral:perfiles'))).toBe(antes)
})

test('varios perfiles, coordenadas manuales y hora ambigua', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Perfiles' }).click()
  await page.getByRole('button', { name: 'Nuevo perfil' }).click()
  await page.getByLabel('Nombre').fill('Otro')
  await page.getByLabel('Fecha de nacimiento').fill('2024-10-27')
  await page.getByLabel('Hora', { exact: true }).fill('02:30:00')
  await page.getByLabel('Latitud').fill('40,4')
  await page.getByLabel('Longitud').fill('-3,7')
  await expect(page.getByLabel('Zona horaria')).toHaveValue('Europe/Madrid')
  await expect(page.getByRole('alert')).toContainText('dos veces')
  await page.getByRole('button', { name: 'UTC+01:00' }).click()
  await expect(page.locator('.desfase')).toContainText('01:30:00')
  await page.getByRole('button', { name: 'Crear perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Otro' })).toBeVisible()
  await page.getByRole('button', { name: 'Perfiles' }).click()
  await page.getByRole('button', { name: 'Abrir' }).click()
  await expect(page.getByRole('heading', { name: 'Referencia' })).toBeVisible()
})

test('el slider mueve las dos capas de tránsito y la natal queda idéntica', async ({ page }) => {
  await abrir(page, {}, { capas: TODAS })
  const antes = { tn: await capa(page, 'tn'), tt: await capa(page, 'tt'), nn: await capa(page, 'nn') }
  expect(JSON.parse(antes.nn)[1].length).toBeGreaterThan(5)
  const caja = (await page.getByRole('slider').boundingBox())!
  await page.mouse.move(caja.x + caja.width / 2, caja.y + 20)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(caja.x + caja.width / 2 + i * 25, caja.y + 20)
    expect(await capa(page, 'nn')).toBe(antes.nn)
  }
  await page.mouse.up()
  await expect(fecha(page)).not.toHaveValue('2027-01-01')
  expect(await capa(page, 'tn')).not.toBe(antes.tn)
  expect(await capa(page, 'tt')).not.toBe(antes.tt)
  expect(await capa(page, 'nn')).toBe(antes.nn)
})

test('al soltar el slider en un extremo se vuelve a centrar', async ({ page }) => {
  await abrir(page)
  const s = page.getByRole('slider')
  const caja = (await s.boundingBox())!
  await page.mouse.move(caja.x + caja.width / 2, caja.y + 20)
  await page.mouse.down()
  await page.mouse.move(caja.x + caja.width + 30, caja.y + 20, { steps: 5 })
  await expect(fecha(page)).toHaveValue('2027-07-03')
  await page.mouse.up()
  await expect(s).toHaveValue('0')
  await expect(fecha(page)).toHaveValue('2027-07-03')
})

test('línea de tiempo: un clic en una marca lleva la rueda a esa fecha', async ({ page }) => {
  await abrir(page)
  const fila = (c: string) => page.locator(`[data-transito="${c}"]`)
  await expect(fila('tn:pluton:sextil:saturno').locator('.exacta')).toHaveCount(3)
  await expect(fila('tn:neptuno:trigono:saturno').locator('.exacta')).toHaveCount(2)
  await fila('tn:saturno:sextil:jupiter').locator('.exacta').click()
  await expect(fecha(page)).toHaveValue('2027-04-12')
  await expect(hora(page)).toHaveValue('12:24')
  await expect(page.locator('[data-prueba=detalle]')).toContainText('Saturno en tránsito sextil Júpiter natal')
  await expect(page.locator('[data-prueba=detalle]')).toContainText('exacto')
  await expect(page.locator('[data-aspecto="tn:saturno:sextil:jupiter"]')).toHaveClass(/activo/)
})

test('rangos: la Luna y los personales se limitan', async ({ page }) => {
  await abrir(page, {}, { filtro: { astros: ['luna', 'sol', 'pluton'], aspectos: ['conjuncion', 'sextil'], puntos: ['sol', 'saturno'] } })
  const de = (a: string) => page.locator(`[data-transito^="tn:${a}:"]`)
  await expect(de('luna')).toHaveCount(0)
  await expect(de('sol')).not.toHaveCount(0)
  await page.getByRole('button', { name: '5 años' }).click()
  await listo(page)
  await expect(de('sol')).toHaveCount(0)
  await expect(de('pluton')).not.toHaveCount(0)
  await page.getByRole('button', { name: '3 meses' }).click()
  await listo(page)
  await expect(de('luna')).not.toHaveCount(0)
})

test('aspecto exacto siguiente y anterior, con filtros', async ({ page }) => {
  await abrir(page, {}, { filtro: { astros: ['pluton'], aspectos: ['sextil'], puntos: ['saturno'] } })
  const sig = page.getByRole('button', { name: 'Exacto siguiente' })
  await sig.click()
  await expect(fecha(page)).toHaveValue('2027-01-27')
  await expect(hora(page)).toHaveValue(/11:(09|10)/)
  await sig.click()
  await expect(fecha(page)).toHaveValue('2027-09-03')
  await sig.click()
  await expect(fecha(page)).toHaveValue('2027-11-30')
  await page.getByRole('button', { name: 'Exacto anterior' }).click()
  await expect(fecha(page)).toHaveValue('2027-09-03')
  await sig.click()
  await expect(fecha(page)).toHaveValue('2027-11-30')
  await sig.click()
  await expect(page.locator('.aviso-control')).toContainText('No hay aspectos exactos en los 10 años siguientes')
})

test('teclado, botones y reproducción', async ({ page }) => {
  await abrir(page)
  await page.keyboard.press('ArrowRight')
  await expect(fecha(page)).toHaveValue('2027-01-02')
  await page.getByRole('button', { name: 'Avanzar 1 mes' }).click()
  await expect(fecha(page)).toHaveValue('2027-02-02')
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Reproducir', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(fecha(page)).not.toHaveValue('2027-02-02')
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Reproducir', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Fecha inicial' }).click()
  await expect(fecha(page)).toHaveValue('2027-01-01')
  await fecha(page).fill('2030-06-15')
  await hora(page).fill('08:30')
  await page.getByRole('heading', { name: 'Referencia' }).click()
  await expect(fecha(page)).toHaveValue('2030-06-15')
  await expect(hora(page)).toHaveValue('08:30')
})

test('las Partes en tránsito solo se activan en la escala Día', async ({ page }) => {
  await abrir(page)
  const casilla = page.getByLabel('Mostrar Fortuna en tránsito')
  await expect(casilla).toBeDisabled()
  await page.getByRole('button', { name: 'Día', exact: true }).click()
  await casilla.check()
  await expect(page.locator('[data-astro="t:fortuna"]')).toBeVisible()
  await page.getByRole('button', { name: 'Mes', exact: true }).click()
  await expect(page.locator('[data-astro="t:fortuna"]')).toHaveCount(0)
})

test('mostrar, ocultar, cambiar modos y orbes', async ({ page }) => {
  await abrir(page)
  await page.getByLabel('Mostrar Plutón en tránsito').uncheck()
  await expect(page.locator('[data-astro="t:pluton"]')).toHaveCount(0)
  await expect(page.locator('[data-aspecto^="tn:pluton:"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Medio' }).click()
  await page.getByRole('button', { name: 'Día ≠ noche' }).click()
  await page.getByLabel('Orbe en tránsito: Júpiter a Plutón').fill('0')
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page.locator('[data-posicion="n:nodoN"]')).toContainText('05°48′36″')
  await expect(page.locator('[data-posicion="n:fortuna"]')).toContainText('14°43′10″')
  await expect(page.locator('[data-aspecto^="tn:saturno:"]')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('[data-posicion="n:nodoN"]')).toContainText('05°48′36″')
})

test('resaltar y fijar un astro y un aspecto', async ({ page }) => {
  await abrir(page)
  await page.locator('[data-astro="n:mercurio"]').click()
  await page.mouse.move(5, 5)
  await expect(page.locator('[data-prueba=detalle]')).toContainText('Mercurio natal Sagitario 23°10′50″')
  await expect(page.locator('[data-astro="n:mercurio"]')).toHaveClass(/activo/)
  await expect(page.locator('[data-astro].apagado')).not.toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-astro].apagado')).toHaveCount(0)
})

test('las etiquetas no saltan mientras corre el tiempo ni se quedan montadas', async ({ page }) => {
  // Mayo de 2000: siete astros en Tauro, con la Luna adelantándolos.
  await abrir(page, { inicioTransito: '2000-05-02T00:00' })
  await page.getByLabel('Velocidad').selectOption('1 día/s')
  await page.keyboard.press('Space')
  const salto = await page.evaluate(async () => {
    let peor = 0
    let antes = new Map<string, number>()
    let previo = 0
    const fin = performance.now() + 4000
    while (performance.now() < fin) {
      const t = await new Promise<number>(requestAnimationFrame)
      const ahora = new Map([...document.querySelectorAll('[data-astro^="t:"]')].map((e) => [e.getAttribute('data-astro')!, Number(e.getAttribute('data-etiqueta'))]))
      // Un cuadro perdido por la carga de la máquina no cuenta como salto.
      if (t - previo < 40) for (const [k, v] of ahora) peor = Math.max(peor, Math.abs(((v - (antes.get(k) ?? v) + 540) % 360) - 180))
      antes = ahora
      previo = t
    }
    return peor
  })
  expect(salto).toBeLessThan(4)
  await page.keyboard.press('Space')
  await page.waitForTimeout(800)
  const pos = await page.locator('[data-astro^="t:"]').evaluateAll((l) => l.map((e) => (Number(e.getAttribute('data-etiqueta')) + 360) % 360).sort((a, b) => a - b))
  pos.forEach((x, i) => expect((pos[(i + 1) % pos.length]! - x + 360) % 360).toBeGreaterThan(5.9))
})

test('copiar tránsitos', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await abrir(page)
  await page.getByRole('button', { name: 'Copiar tránsitos' }).click()
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
  const t = await page.evaluate(() => navigator.clipboard.readText())
  expect(t).toContain('Fecha: 2027-01-01 00:00 UTC−05:00')
  expect(t).toContain('- Sol: Capricornio 10°28′')
  expect(t).toMatch(/- .+ (sextil|trígono|cuadratura|conjunción|oposición) .+: orbe \d+°\d\d′, (aplicativo|separativo)/)
})

test('en latitud polar avisa de las casas Porfirio', async ({ page }) => {
  await abrir(page, { lugar: { ...PERFIL.lugar, lat: 78 } })
  await expect(page.getByRole('alert')).toContainText('Porfirio')
})

test('funciona sin internet y no pide nada fuera del equipo', async ({ page, context }) => {
  const fuera: string[] = []
  const errores: string[] = []
  await context.route((u) => u.hostname !== '127.0.0.1', (r) => {
    fuera.push(r.request().url())
    return r.abort()
  })
  page.on('pageerror', (e) => errores.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()) })
  await abrir(page)
  await expect(page.locator('[data-transito]')).not.toHaveCount(0)
  await page.getByRole('button', { name: 'Perfiles' }).click()
  await page.getByRole('button', { name: 'Nuevo perfil' }).click()
  await page.getByRole('combobox', { name: 'Ciudad' }).pressSequentially('londres')
  await expect(page.getByRole('listbox').getByRole('option').first()).toContainText('Reino Unido')
  expect(await page.evaluate(() => document.fonts.check('13px B612'))).toBe(true)
  expect(fuera).toEqual([])
  expect(errores).toEqual([])
})

test('a 1280 × 800 la rueda y el slider caben juntos', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.rueda')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.control')).toBeInViewport({ ratio: 0.97 })
  const tapado = await page.evaluate(() => document.querySelector('.detalle')!.getBoundingClientRect().bottom - document.querySelector('.control')!.getBoundingClientRect().top)
  expect(tapado).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280)
})

test('rueda con fondo blanco, solo símbolos y conjunciones sin línea', async ({ page }) => {
  // Quien venía de la versión anterior conserva sus ajustes, pero pasa al fondo blanco.
  await page.addInitScript(() => localStorage.setItem('carta-astral:ajustes:1', JSON.stringify({ tema: 'oscuro', capas: { tn: true, tt: true, nn: true } })))
  await abrir(page)
  await expect(page.getByLabel('Natal ↔ natal')).toBeChecked()
  const color = (s: string, p: 'color' | 'backgroundColor') => page.locator(s).first().evaluate((e, k) => getComputedStyle(e)[k], p)
  expect(await color('body', 'backgroundColor')).toBe('rgb(255, 255, 255)')
  expect(await color('[data-astro="t:sol"]', 'color')).toBe('rgb(255, 204, 0)')
  expect(await color('[data-astro="n:urano"]', 'color')).toBe('rgb(51, 92, 214)')
  await expect(page.locator('[data-astro] text')).toHaveCount(0)
  await expect(page.locator('[data-fila*=":conjuncion:"]')).not.toHaveCount(0)
  await expect(page.locator('[data-aspecto*=":conjuncion:"]')).toHaveCount(0)
})
