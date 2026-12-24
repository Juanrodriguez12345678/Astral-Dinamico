import { expect, test } from 'vitest'
import { norm360 } from '../src/core/angulos'
import { separar } from '../src/core/disposicion'

const items = (l: number[]) => l.map((lon, i) => ({ id: `p${i}`, lon }))

test('separa lo amontonado, también sobre 0° Aries, y deja quieto lo demás', () => {
  const lista = items([359, 0.5, 1, 2, 100, 200])
  const d = separar(lista, 5)
  const pos = lista.map((x) => x.lon + d[x.id]!)
  for (let i = 0; i < 3; i++) expect(norm360(pos[i + 1]! - pos[i]!)).toBeCloseTo(5)
  expect(d.p4).toBe(0)
  expect(d.p5).toBe(0)
})

test('sin cambios de orden, un movimiento pequeño produce un desplazamiento pequeño', () => {
  let antes = separar(items([10, 11, 14, 30, 359]), 5)
  for (let x = 14; x < 29; x += 0.05) {
    const d = separar(items([10, 11, x, 30, 359]), 5)
    for (const k of Object.keys(d)) expect(Math.abs(d[k]! - antes[k]!)).toBeLessThan(0.2)
    antes = d
  }
})
