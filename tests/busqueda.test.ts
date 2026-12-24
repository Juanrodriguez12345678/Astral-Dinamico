import { describe, expect, test } from 'vitest'
import { norm180 } from '../src/core/angulos'
import { ANGULO, ASPECTOS, type Astro, ASTROS_BUSCABLES } from '../src/core/catalogo'
import { type Consulta, exactaEnRango, filasDeAstro, Muestras, paso, trayectoria } from '../src/core/busqueda'
import { type Cuerpo, CUERPOS, idCuerpo, jdAMs, msAJd, posicion } from '../src/core/motor'
import { aj, modos, objetivos, swe } from './referencia'

const m = new Muestras(swe)
const consulta = (astros: Astro[]): Consulta => ({ astros, aspectos: [...ASPECTOS], natal: objetivos(), ajustes: aj, modos })
const jd = (a: number, mes: number, d: number) => msAJd(swe, Date.UTC(a, mes - 1, d))
const LENTOS: Astro[] = ['jupiter', 'saturno', 'urano', 'neptuno', 'pluton']

describe('criterio 2: fechas exactas de 2027', () => {
  const filas = LENTOS.flatMap((a) => filasDeAstro(swe, m, consulta(LENTOS), a, jd(2027, 1, 1), jd(2028, 1, 1)))
  test.each([
    ['tn:pluton:sextil:saturno', ['2027-01-27T16:10Z', '2027-09-03T09:59Z', '2027-11-30T08:02Z']],
    ['tn:neptuno:trigono:saturno', ['2027-04-23T21:04Z', '2027-09-30T15:41Z']],
    ['tn:saturno:sextil:jupiter', ['2027-04-12T17:24Z']],
    ['tn:urano:cuadratura:luna', ['2027-07-02T21:59Z', '2027-12-03T00:10Z']],
  ])('%s', (clave, fechas) => {
    const reales = filas.find((f) => f.clave === clave)!.exactas.map((x) => jdAMs(swe, x))
    expect(reales).toHaveLength(fechas.length)
    fechas.forEach((f, i) => expect(Math.abs(reales[i]! - Date.parse(f))).toBeLessThanOrEqual(120_000))
  })
  test('cada fecha exacta lo es también para el motor', () => {
    const natal = new Map(objetivos().map((o) => [o.punto, o.lon]))
    for (const f of filas) for (const t of f.exactas) {
      const p = posicion(swe, t, idCuerpo(swe, f.astro as Cuerpo, modos))
      expect(Math.abs(Math.abs(norm180(p.lon - natal.get(f.punto)!)) - ANGULO[f.tipo])).toBeLessThan(1e-6)
    }
  })
})

test('la interpolación coincide con el motor en todos los cuerpos', () => {
  for (const c of CUERPOS) {
    const ipl = idCuerpo(swe, c, modos)
    for (const s of trayectoria(m, ipl, paso(c), jd(2027, 2, 1), jd(2027, 6, 1))) {
      const u = (s.u0 + s.u1) / 2
      const y = ((s.c3 * u + s.c2) * u + s.c1) * u + s.c0
      expect(Math.abs(norm180(y - posicion(swe, s.t0 + u * s.h, ipl).lon)), c).toBeLessThan(3 / 3600)
    }
  }
})

test('afina con el motor cuando el astro pasa junto al Sol', () => {
  // Cerca de su conjunción con el Sol, la curvatura de la luz desplaza a Urano más de 2″ durante horas.
  const ipl = idCuerpo(swe, 'urano', modos)
  let peor = { t: 0, error: 0 }
  for (const s of trayectoria(m, ipl, 1, jd(2027, 2, 1), jd(2027, 7, 1))) {
    const u = (s.u0 + s.u1) / 2
    const error = Math.abs(norm180(((s.c3 * u + s.c2) * u + s.c1) * u + s.c0 - posicion(swe, s.t0 + u * s.h, ipl).lon))
    if (error > peor.error) peor = { t: s.t0 + u * s.h, error }
  }
  expect(peor.error * 3600).toBeGreaterThan(1)
  const lon = posicion(swe, peor.t, ipl).lon
  const q = { ...consulta(['urano']), natal: [{ punto: 'sol' as const, lon }], aspectos: ['conjuncion' as const] }
  const [f] = filasDeAstro(swe, m, q, 'urano', peor.t - 5, peor.t + 5)
  expect(Math.abs(f!.exactas[0]! - peor.t) * 1440).toBeLessThan(2)
})

test('encuentra los dos contactos breves junto a una estación, entre dos muestras', () => {
  // Para cada estación de 2027 se coloca un punto natal a una distancia ínfima del extremo.
  let probadas = 0
  for (const a of ['mercurio', 'jupiter', 'saturno', 'urano', 'neptuno', 'pluton'] as const) {
    const ipl = idCuerpo(swe, a, modos)
    const segs = trayectoria(m, ipl, paso(a), jd(2027, 1, 1), jd(2028, 1, 1))
    for (let i = 1; i < segs.length; i++) {
      const [x, y] = [segs[i - 1]!, segs[i]!]
      if (y.u0 === 0 || y.y1 - y.y0 > 0 === x.y1 - x.y0 > 0) continue
      const lon = y.y0 + (y.y1 > y.y0 ? 1 : -1) * 1e-6
      const t = y.t0 + y.u0 * y.h
      const q = { ...consulta([a]), natal: [{ punto: 'sol' as const, lon }], aspectos: ['conjuncion' as const] }
      const [f] = filasDeAstro(swe, m, q, a, t - 5, t + 5)
      expect(f!.exactas, `${a} ${t}`).toHaveLength(2)
      expect(f!.exactas[1]! - f!.exactas[0]!).toBeLessThan(paso(a))
      probadas++
    }
  }
  expect(probadas).toBeGreaterThan(10)
})

test('una pasada por orbe que no llega a ser exacta también aparece, y los bordes quedan marcados', () => {
  const filas = LENTOS.flatMap((a) => filasDeAstro(swe, m, consulta(LENTOS), a, jd(2027, 1, 1), jd(2028, 1, 1)))
  expect(filas.some((f) => f.exactas.length === 0 && f.tramos.some((t) => !t.abiertoInicio && !t.abiertoFin))).toBe(true)
  expect(filas.some((f) => f.tramos[0]!.abiertoInicio)).toBe(true)
  expect(filas.some((f) => f.tramos.at(-1)!.abiertoFin)).toBe(true)
  for (const f of filas) for (const x of f.exactas) expect(f.tramos.some((t) => t.inicio <= x && x <= t.fin)).toBe(true)
})

test('siguiente y anterior recorren las mismas fechas que la línea de tiempo', () => {
  const q = consulta(LENTOS)
  const [a, b] = [jd(2027, 1, 1), jd(2027, 7, 1)]
  const todas = LENTOS.flatMap((x) => filasDeAstro(swe, m, q, x, a, b)).flatMap((f) => f.exactas).sort((x, y) => x - y)
  const recorrer = (dir: 1 | -1) => {
    const res: number[] = []
    let [d, h] = [a, b]
    for (;;) {
      const e = exactaEnRango(swe, m, q, d, h, dir)
      if (!e) return res
      res.push(e.jd)
      if (dir === 1) d = e.jd + 1e-5
      else h = e.jd - 1e-5
    }
  }
  const ida = recorrer(1)
  const vuelta = recorrer(-1).reverse()
  expect(ida).toHaveLength(todas.length)
  expect(vuelta).toHaveLength(todas.length)
  todas.forEach((t, i) => {
    expect(Math.abs(ida[i]! - t)).toBeLessThan(1e-6)
    expect(Math.abs(vuelta[i]! - t)).toBeLessThan(1e-6)
  })
})

test('contraste con fuerza bruta: los mismos cruces, incluidos Aries 0° y ±180°', () => {
  // Muestreo directo del motor cada hora durante dos meses, con la diferencia normalizada.
  const [a, b] = [jd(2027, 3, 1), jd(2027, 5, 1)]
  const natal = objetivos().filter((o) => ['sol', 'mercurio', 'luna', 'jupiter'].includes(o.punto))
  for (const astro of ['sol', 'luna', 'mercurio'] as const) {
    const ipl = idCuerpo(swe, astro, modos)
    const lons: number[] = []
    for (let t = a; t < b; t += 1 / 24) lons.push(posicion(swe, t, ipl).lon)
    lons.push(posicion(swe, b, ipl).lon)
    let n = 0
    for (const o of natal) for (const tipo of ASPECTOS) {
      const ang = ANGULO[tipo]
      for (const g of ang % 180 === 0 ? [ang] : [ang, -ang]) {
        const f = lons.map((l) => norm180(l - o.lon - g))
        for (let i = 1; i < f.length; i++) if (f[i - 1]! < 0 !== f[i]! < 0 && Math.abs(f[i]! - f[i - 1]!) < 180) n++
      }
    }
    const filas = filasDeAstro(swe, m, { ...consulta([astro]), natal }, astro, a, b)
    expect(filas.reduce((s, x) => s + x.exactas.length, 0), astro).toBe(n)
  }
})

test('todos los astros buscables dan resultados finitos en los límites de las efemérides', () => {
  for (const a of ASTROS_BUSCABLES) {
    for (const t of [jd(1200, 1, 12), jd(2399, 10, 1)]) {
      for (const f of filasDeAstro(swe, m, consulta([a]), a, t, t + 60)) expect(f.tramos.every((x) => x.fin >= x.inicio)).toBe(true)
    }
  }
})
