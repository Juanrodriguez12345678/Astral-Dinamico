import initSwe3 from 'swe3wasm'
import { expect, test } from 'vitest'

const swe = await initSwe3()

// Valores del ejemplo documentado en node_modules/swe3wasm/llms.txt.
test('swe3wasm carga y reproduce el ejemplo de su documentación', () => {
  const t = swe.utc_to_jd(2026, 12, 11, 13, 30, 0, swe.SE_GREG_CAL)
  expect(t.retflag).not.toBe(swe.ERR)
  const ut1 = t.dret[1]!

  const sol = swe.calc_ut(ut1, swe.SE_SUN)
  expect(sol.retflag).not.toBe(swe.ERR)
  expect(Math.abs(sol.xx[0]! - (240 + 19 + 31 / 60))).toBeLessThan(1 / 60)

  const casas = swe.houses(ut1, 47.3769, 8.5417, 'P')
  expect(casas.retflag).not.toBe(swe.ERR)
  expect(Math.abs(casas.ascmc[swe.SE_ASC]! - (30 + 10 + 43 / 60))).toBeLessThan(1 / 60)
})

test('en latitud polar Placidus devuelve ERR con cúspides utilizables', () => {
  const ut1 = swe.utc_to_jd(2026, 12, 11, 13, 30, 0, swe.SE_GREG_CAL).dret[1]!
  const placidus = swe.houses(ut1, 78, 15, 'P')
  const porfirio = swe.houses(ut1, 78, 15, 'O')
  expect(placidus.retflag).toBe(swe.ERR)
  expect(Array.from(placidus.cusps)).toEqual(Array.from(porfirio.cusps))
})
