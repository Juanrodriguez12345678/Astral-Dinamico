import { expect, type Page, test } from '@playwright/test'
import { abrir, listo } from './comun'

const panel = (page: Page, nombre: string) => page.getByRole('group', { name: 'Paneles' }).getByRole('button', { name: nombre, exact: true })
const chat = (page: Page) => page.getByRole('region', { name: 'Chat' })
const fecha = (page: Page) => page.getByLabel('Fecha del tránsito')
const EXACTO = Date.UTC(2027, 3, 12, 17, 24)
const SAT = 'tn:saturno:sextil:jupiter'
const linea = (...e: object[]) => e.map((x) => JSON.stringify(x)).join('\n') + '\n'
const SESION = '3f2b8c1e-6a57-4d1e-9d0a-0f5f1f6b7a11'

/** Servidor del chat simulado: ninguna prueba llama a Claude. */
async function simular(page: Page, respuesta: string) {
  const vistas: { sesion: string | null; mensaje: string; vista: Record<string, unknown> }[] = []
  const borradas: string[] = []
  await page.route('**/api/**', async (r) => {
    const q = r.request()
    if (q.method() === 'DELETE') {
      borradas.push(q.url())
      return r.fulfill({ json: {} })
    }
    if (q.headers().authorization !== 'Bearer correcta-y-larga') return r.fulfill({ status: 401, json: { error: 'Clave incorrecta.' } })
    if (q.url().endsWith('/entrar')) return r.fulfill({ json: {} })
    vistas.push(q.postDataJSON())
    return r.fulfill({ contentType: 'application/x-ndjson', body: respuesta })
  })
  return { vistas, borradas }
}
async function entrar(page: Page) {
  await panel(page, 'Chat').click()
  await chat(page).getByLabel('Clave del chat').fill('correcta-y-larga')
  await chat(page).getByRole('button', { name: 'Entrar' }).click()
  await expect(chat(page).getByLabel('Mensaje')).toBeVisible()
}

test('cada panel se oculta por separado y la elección se conserva', async ({ page }) => {
  await abrir(page)
  const ancho = async () => (await page.locator('.centro').boundingBox())!.width
  const inicial = await ancho()
  for (const [boton, region] of [['Posiciones', 'Posiciones'], ['Aspectos', 'Aspectos activos'], ['Línea de tiempo', 'Línea de tiempo']] as const) {
    await panel(page, boton).click()
    await expect(page.getByRole('region', { name: region })).toBeHidden()
  }
  expect(await ancho()).toBe(1280)
  await page.reload()
  await expect(page.locator('.rueda')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Aspectos activos' })).toBeHidden()
  await panel(page, 'Aspectos').click()
  await expect(page.getByRole('region', { name: 'Aspectos activos' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Posiciones' })).toBeHidden()
  await panel(page, 'Posiciones').click()
  await panel(page, 'Línea de tiempo').click()
  expect(await ancho()).toBe(inicial)
})

test('todas las combinaciones caben sin desbordar ni montarse', async ({ page }) => {
  await abrir(page)
  await panel(page, 'Chat').click()
  for (const w of [1280, 1500, 1920, 900, 420]) {
    await page.setViewportSize({ width: w, height: 900 })
    for (const quitar of [null, 'Posiciones', 'Aspectos', 'Chat'] as const) {
      if (quitar) await panel(page, quitar).click()
      const r = await page.evaluate(() => {
        const cajas = [...document.querySelectorAll('.panel, .centro')].map((e) => e.getBoundingClientRect())
        const montan = cajas.some((a, i) => cajas.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1))
        return { montan, sobra: document.documentElement.scrollWidth - innerWidth, alto: Math.min(...cajas.map((c) => c.height)) }
      })
      expect(r.montan, `${w} sin ${quitar}`).toBe(false)
      if (w >= 900) expect(r.sobra, `${w} sin ${quitar}`).toBeLessThanOrEqual(0)
      expect(r.alto).toBeGreaterThan(200)
      if (quitar) await panel(page, quitar).click()
    }
  }
})

test('el campo para escribir queda a la vista a 1280 × 800, también al bajar', async ({ page }) => {
  await simular(page, linea({ t: 'fin' }))
  await abrir(page)
  await entrar(page)
  for (const y of [0, 60]) {
    await page.evaluate((v) => scrollTo(0, v), y)
    await expect(chat(page).getByLabel('Mensaje')).toBeInViewport({ ratio: 1 })
  }
  await page.evaluate(() => scrollTo(0, 0))
  const tapado = await page.evaluate(() => document.querySelector('.detalle')!.getBoundingClientRect().bottom - document.querySelector('.control')!.getBoundingClientRect().top)
  expect(tapado).toBeLessThanOrEqual(0)
  await expect(page.locator('.control')).toBeInViewport({ ratio: 0.97 })
})

test('preguntar: envía lo que se ve, mueve la carta y enlaza fechas comprobadas', async ({ page }) => {
  const { vistas, borradas } = await simular(page, linea(
    { t: 'sesion', id: SESION }, { t: 'herramienta', nombre: 'mover_carta' }, { t: 'mover', ms: EXACTO, clave: SAT },
    { t: 'texto', v: 'Saturno hace sextil a tu **Júpiter** el [12 de abril](ir:2027-04-12T12:24|tn:saturno:sextil:jupiter).\n\n' },
    { t: 'texto', v: '- Vuelve el [5 de mayo de 2029](ir:2029-05-05T12:00|tn:saturno:sextil:jupiter)\n- Mira el [1 de junio](ir:2027-06-01)' }, { t: 'fin' },
  ))
  await abrir(page)
  await panel(page, 'Chat').click()
  await chat(page).getByLabel('Clave del chat').fill('otra')
  await chat(page).getByRole('button', { name: 'Entrar' }).click()
  await expect(chat(page).getByRole('alert')).toContainText('Clave incorrecta')
  await chat(page).getByLabel('Clave del chat').fill('correcta-y-larga')
  await chat(page).getByRole('button', { name: 'Entrar' }).click()

  const caja = chat(page).getByLabel('Mensaje')
  await caja.fill('¿Cuándo es exacto Saturno?')
  await caja.press('Enter')
  await expect(fecha(page)).toHaveValue('2027-04-12')
  await expect(page.locator('[data-prueba="detalle"]')).toContainText('Saturno en tránsito sextil Júpiter natal')
  await expect(chat(page).getByRole('button', { name: /^Carta en 12 abr 2027/ })).toBeVisible()
  await expect(chat(page).locator('b')).toHaveText('Júpiter')

  // Una fecha en la que el aspecto no está en orbe queda como texto, sin enlace.
  await expect(chat(page).getByText('5 de mayo de 2029')).toBeVisible()
  await expect(chat(page).getByRole('button', { name: '5 de mayo de 2029' })).toHaveCount(0)
  await chat(page).getByRole('button', { name: '1 de junio' }).click()
  await expect(fecha(page)).toHaveValue('2027-06-01')

  expect(vistas[0]!.sesion).toBeNull()
  expect(vistas[0]!.vista).toMatchObject({ ms: Date.UTC(2027, 0, 1, 5), zona: 'America/Bogota' })
  expect(JSON.stringify(vistas[0])).not.toMatch(/Referencia|Bogotá|1986|4\.61/)

  // Ocultar el panel no borra la conversación; «Nuevo chat», sí.
  await panel(page, 'Chat').click()
  await panel(page, 'Chat').click()
  await expect(chat(page).getByText('¿Cuándo es exacto Saturno?')).toBeVisible()
  await caja.fill('Otra')
  await caja.press('Enter')
  await expect.poll(() => vistas.length).toBe(2)
  expect(vistas[1]!.sesion).toBe(SESION)
  await chat(page).getByRole('button', { name: 'Nuevo chat' }).click()
  await expect(chat(page).getByRole('listitem')).toHaveCount(0)
  expect(borradas[0]).toContain(SESION)
  await page.reload()
  await listo(page)
  await expect(chat(page).getByRole('listitem')).toHaveCount(0)
})

test('si el chat falla, se explica y la carta sigue funcionando', async ({ page }) => {
  await simular(page, linea({ t: 'sesion', id: SESION }, { t: 'texto', v: 'Empiezo' }))
  await abrir(page)
  await entrar(page)
  await chat(page).getByRole('button', { name: '¿Qué viene en los próximos tres meses?' }).click()
  await expect(chat(page).getByText('La respuesta se cortó.')).toBeVisible()
  await page.unroute('**/api/**')
  await page.route('**/api/**', (r) => r.abort())
  await chat(page).getByLabel('Mensaje').fill('hola')
  await chat(page).getByRole('button', { name: 'Enviar' }).click()
  await expect(chat(page).getByText('No se pudo conectar con el chat')).toBeVisible()
  await page.getByRole('button', { name: 'Avanzar 1 día' }).click()
  await expect(fecha(page)).toHaveValue('2027-01-02')
})

test('capturas del chat', async ({ page }) => {
  await simular(page, linea(
    { t: 'sesion', id: SESION }, { t: 'mover', ms: EXACTO, clave: SAT },
    { t: 'texto', v: 'Te llevé al [12 de abril de 2027](ir:2027-04-12T12:24|tn:saturno:sextil:jupiter), cuando **Saturno en Aries hace un sextil exacto a tu Júpiter natal** en Acuario.\n\nSaturno da estructura a lo que Júpiter quiere ampliar. Suele leerse como un buen momento para planear con calma y sostener lo que ya empezó.\n\n- Plutón en sextil a tu Saturno: [27 de enero](ir:2027-01-27T11:10|tn:pluton:sextil:saturno)\n- Neptuno en trígono a tu Saturno: [23 de abril](ir:2027-04-23T16:04|tn:neptuno:trigono:saturno)' }, { t: 'fin' },
  ))
  for (const [w, h, tema] of [[1280, 800, 'claro'], [1920, 1080, 'oscuro']] as const) {
    await page.setViewportSize({ width: w, height: h })
    if (w === 1280) {
      await abrir(page)
      await entrar(page)
    } else await page.getByRole('button', { name: 'Tema oscuro' }).click()
    await chat(page).getByLabel('Mensaje').fill('¿Cuándo es lo más fuerte de Saturno este año?')
    await chat(page).getByRole('button', { name: 'Enviar' }).click()
    await expect(chat(page).locator('.mensaje.agente').last()).toContainText('23 de abril')
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: `capturas/chat-${tema}-${w}.png` })
  }
  await panel(page, 'Aspectos').click()
  await page.screenshot({ path: 'capturas/chat-sin-aspectos.png' })
})
