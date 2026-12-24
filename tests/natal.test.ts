import { describe, expect, test } from 'vitest'
import { norm180 } from '../src/core/angulos'
import { type Punto, SIGNOS } from '../src/core/catalogo'
import { casaDe, casas, jdAMs, MS_MAX, MS_MIN, msAJd } from '../src/core/motor'
import { carta, swe } from './referencia'

const lon = (t: string) => {
  const [, signo, g, m, s] = /^(\S+) (\d+)°(\d+)′(?:(\d+)″)?$/.exec(t)!
  return SIGNOS.indexOf(signo as (typeof SIGNOS)[number]) * 30 + +g! + +m! / 60 + +(s ?? 0) / 3600
}
const cerca = (real: number, esperado: string, segundos: number) =>
  expect(Math.abs(norm180(real - lon(esperado))) * 3600).toBeLessThanOrEqual(segundos)

describe('criterio 1: carta natal', () => {
  test.each<[Punto, string, boolean]>([
    ['sol', 'Capricornio 10°28′42″', false], ['luna', 'Virgo 07°49′14″', false], ['mercurio', 'Sagitario 23°10′50″', false],
    ['venus', 'Capricornio 06°04′00″', false], ['marte', 'Escorpio 10°41′53″', false], ['jupiter', 'Acuario 18°17′56″', false],
    ['saturno', 'Sagitario 05°10′54″', false], ['urano', 'Sagitario 19°30′44″', false], ['neptuno', 'Capricornio 03°35′40″', false],
    ['pluton', 'Escorpio 06°55′01″', false], ['nodoN', 'Tauro 06°47′26″', true], ['lilith', 'Géminis 16°24′12″', false],
  ])('%s', (p, esperado, retro) => {
    cerca(carta().puntos[p].lon, esperado, 5)
    expect(carta().puntos[p].vel < 0).toBe(retro)
  })
  test('nodo y Lilith medios', () => {
    const p = carta({ nodo: 'medio', lilith: 'media' }).puntos
    cerca(p.nodoN.lon, 'Tauro 05°48′36″', 5)
    expect(p.nodoN.vel).toBeLessThan(0)
    cerca(p.lilith.lon, 'Tauro 23°38′39″', 5)
    expect(p.lilith.vel).toBeGreaterThan(0)
  })
  test('ejes, casas y Partes', () => {
    const { puntos: p, casas: c, nocturna } = carta()
    expect(nocturna).toBe(true)
    cerca(p.ac.lon, 'Libra 12°04′', 60)
    cerca(p.mc.lon, 'Cáncer 10°33′', 60)
    cerca(c.cuspides[1]!, 'Escorpio 13°03′', 60)
    cerca(c.cuspides[2]!, 'Sagitario 12°19′', 60)
    cerca(c.cuspides[4]!, 'Acuario 09°32′', 60)
    cerca(c.cuspides[5]!, 'Piscis 10°23′', 60)
    cerca(p.fortuna.lon, 'Géminis 09°24′', 60)
    cerca(p.infortunio.lon, 'Virgo 17°35′', 60)
    const s = carta({ partes: 'secta' }).puntos
    cerca(s.fortuna.lon, 'Acuario 14°43′', 60)
    cerca(s.infortunio.lon, 'Escorpio 06°33′', 60)
  })
})

test('UTC ↔ UT1 ida y vuelta en todo el rango', () => {
  for (const ms of [MS_MIN, Date.UTC(1850, 5, 1, 3, 4, 5), Date.UTC(1999, 11, 31, 23, 59, 59), Date.UTC(2027, 3, 3), MS_MAX]) {
    expect(Math.abs(jdAMs(swe, msAJd(swe, ms)) - ms)).toBeLessThanOrEqual(1)
  }
})

test('en latitud polar avisa y usa cúspides Porfirio', () => {
  const c = casas(swe, msAJd(swe, Date.UTC(1986, 0, 1, 5)), { lat: 78, lon: 15 })
  expect(c.porfirio).toBe(true)
  expect(new Set(c.cuspides).size).toBe(12)
  expect(carta().casas.porfirio).toBe(false)
})

test('las cúspides pertenecen a su casa, también cruzando 0° Aries', () => {
  const { cuspides } = carta().casas
  cuspides.forEach((c, i) => expect(casaDe(cuspides, c + 1e-6)).toBe(i + 1))
})
