import { describe, expect, test } from 'vitest'
import { orbeNatal, orbeTransito } from '../src/core/ajustes'
import { aspectosNatales, aspectosTransito, aspectosTransitoNatal } from '../src/core/aspectos'
import { transito } from '../src/core/motor'
import { aj, carta, LUGAR, modos, NACIMIENTO, swe } from './referencia'

const p = (lon: number, vel = 1) => ({ lon, vel })

describe('orbes iniciales', () => {
  test.each([
    ['cuadratura', 'sol', 'marte', 8], ['trigono', 'marte', 'saturno', 6], ['sextil', 'sol', 'luna', 4],
    ['quincuncio', 'marte', 'luna', 3], ['semisextil', 'sol', 'marte', 2], ['semicuadratura', 'marte', 'pluton', 2],
  ] as const)('natal %s %s–%s', (t, a, b, o) => expect(orbeNatal(aj, t, a, b)).toBe(o))
  test.each([
    ['cuadratura', 'marte', undefined, 3], ['sextil', 'pluton', undefined, 2], ['conjuncion', 'luna', undefined, 1],
    ['quincuncio', 'sol', undefined, 1], ['semisextil', 'jupiter', undefined, 1], ['trigono', 'sol', 'pluton', 2],
    ['trigono', 'jupiter', 'nodoN', 1],
  ] as const)('tránsito %s %s–%s', (t, a, b, o) => expect(orbeTransito(aj, t, a, b)).toBe(o))
})

describe('aplicativo y separativo', () => {
  const estado = (lon: number, vel: number, natal = 100) => aspectosTransitoNatal({ marte: p(lon, vel) }, { sol: p(natal) }, aj)[0]!.estado
  test('directo', () => {
    expect(estado(99, 1)).toBe('aplicativo')
    expect(estado(101, 1)).toBe('separativo')
  })
  test('retrógrado', () => {
    expect(estado(101, -1)).toBe('aplicativo')
    expect(estado(99, -1)).toBe('separativo')
  })
  test('en los dos lados del círculo y en la oposición', () => {
    expect(estado(189, 1)).toBe('aplicativo')
    expect(estado(9, 1)).toBe('aplicativo')
    expect(estado(279, 1)).toBe('aplicativo')
    expect(estado(281, 1)).toBe('separativo')
  })
  test('entre tránsitos cuenta la velocidad relativa', () => {
    const [a] = aspectosTransito({ sol: p(99, 1), mercurio: p(100, 1.5) }, aj)
    expect(a!.estado).toBe('separativo')
  })
})

describe('ejes sin repeticiones', () => {
  const natal = { nodoN: p(10), nodoS: p(190), ac: p(100), dc: p(280), mc: p(10.5), ic: p(190.5) }
  const claves = (lon: number, n: object = natal) => aspectosTransitoNatal({ marte: p(lon) }, n, aj).map((a) => a.clave).sort()
  test('conjunción al extremo que corresponda, sin la oposición equivalente', () => {
    expect(claves(280)).toEqual(['tn:marte:conjuncion:dc', 'tn:marte:cuadratura:mc', 'tn:marte:cuadratura:nodoN'])
    expect(claves(100)).toEqual(['tn:marte:conjuncion:ac', 'tn:marte:cuadratura:mc', 'tn:marte:cuadratura:nodoN'])
  })
  test('con el extremo oculto queda la oposición al principal', () => {
    expect(claves(280, { ac: p(100) })).toEqual(['tn:marte:oposicion:ac'])
  })
  test('los extremos de un eje no se aspectan entre sí y dos ejes dan una sola conjunción', () => {
    expect(aspectosNatales(natal, aj).map((a) => a.clave).sort()).toEqual([
      'nn:ac:cuadratura:mc', 'nn:nodoN:conjuncion:mc', 'nn:nodoN:cuadratura:ac',
    ])
  })
  test('Nodo en tránsito sobre el Nodo natal: una sola fila', () => {
    const t = { nodoN: p(10, -0.05), nodoS: p(190, -0.05) }
    const n = { nodoN: p(10.2), nodoS: p(190.2) }
    expect(aspectosTransitoNatal(t, n, aj).map((a) => a.clave)).toEqual(['tn:nodoN:conjuncion:nodoN'])
  })
})

describe('criterio 3: capas y paso por 0° Aries', () => {
  test('ningún aspecto falso ni salto al cruzar 0° Aries', () => {
    // El Sol cruza 0° Aries en marzo de 2027: minuto a minuto, el orbe es continuo.
    const natal = carta().puntos
    const ini = Date.UTC(2027, 2, 20, 18)
    let antes = new Map<string, number>()
    let min = 360
    for (let i = 0; i < 360; i++) {
      const t = transito(swe, ini + i * 60_000, modos, null)
      min = Math.min(min, t.sol!.lon)
      const ahora = new Map(aspectosTransitoNatal(t, natal, aj).map((a) => [a.clave, a.orbe]))
      for (const [k, o] of ahora) {
        const previo = antes.get(k)
        if (previo !== undefined) expect(Math.abs(o - previo)).toBeLessThan(0.02)
        else if (i > 0) expect(o).toBeGreaterThan(0.95)
      }
      antes = ahora
    }
    expect(min).toBeLessThan(0.2)
  })
  test('aspecto a través de 0° Aries', () => {
    const [a] = aspectosTransitoNatal({ marte: p(359.5) }, { sol: p(0.5) }, aj)
    expect(a).toMatchObject({ tipo: 'conjuncion', estado: 'aplicativo' })
    expect(a!.orbe).toBeCloseTo(1)
  })
  test('las Partes en tránsito solo existen con lugar, y en el instante natal coinciden', () => {
    expect(transito(swe, NACIMIENTO, modos, null).fortuna).toBeUndefined()
    const t = transito(swe, NACIMIENTO, modos, LUGAR)
    expect(t.fortuna!.lon).toBeCloseTo(carta().puntos.fortuna.lon, 8)
    expect(t.infortunio!.lon).toBeCloseTo(carta().puntos.infortunio.lon, 8)
  })
})
