import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { buscarCiudades, ciudadCercana, leerCiudades } from '../src/core/ciudades'
import { leerDesfase, textoDesfase, textoGrado, textoLongitud } from '../src/core/formato'
import { combinarPerfiles, exportarPerfiles, leerPerfiles, type Perfil, resolverHora } from '../src/core/perfil'

const lugar = (zona: string, lon = -74.08) => ({ nombre: 'X', lat: 4.61, lon, zona })
const base: Perfil = {
  id: '1', nombre: 'Prueba', fecha: '1986-01-01', hora: '00:00:00', tipoHora: 'local', desfaseManual: null,
  lugar: lugar('America/Bogota'), inicioTransito: null, lugarTransito: null,
}
const utc = (p: Partial<Perfil>) => new Date(resolverHora({ ...base, ...p })!.ms).toISOString()

describe('hora de nacimiento', () => {
  test('local, UT y LMT', () => {
    expect(utc({})).toBe('1986-01-01T05:00:00.000Z')
    expect(utc({ tipoHora: 'ut' })).toBe('1986-01-01T00:00:00.000Z')
    expect(utc({ tipoHora: 'lmt', lugar: lugar('America/Bogota', -75) })).toBe('1986-01-01T05:00:00.000Z')
  })
  test('reglas históricas: Colombia tuvo horario de verano en 1992', () => {
    expect(resolverHora({ ...base, fecha: '1992-07-01' })!.desfase).toBe(-240)
    expect(resolverHora({ ...base, fecha: '1880-07-01' })!.desfase).toBeCloseTo(-(4 * 60 + 56 + 16 / 60), 2)
  })
  test('hora ambigua e inexistente', () => {
    const madrid = lugar('Europe/Madrid')
    expect(resolverHora({ ...base, lugar: madrid, fecha: '2024-10-27', hora: '02:30:00' })).toMatchObject({ aviso: 'ambigua', opciones: [120, 60], desfase: 120 })
    expect(resolverHora({ ...base, lugar: madrid, fecha: '2024-03-31', hora: '02:30:00' })).toMatchObject({ aviso: 'inexistente', opciones: [60, 120] })
    expect(resolverHora({ ...base, lugar: madrid, fecha: '2024-03-31', hora: '03:30:00' })!.aviso).toBeNull()
  })
  test('desfase corregido y datos inválidos', () => {
    expect(utc({ desfaseManual: -240 })).toBe('1986-01-01T04:00:00.000Z')
    expect(resolverHora({ ...base, fecha: '1986-02-30' })).toBeNull()
    expect(resolverHora({ ...base, fecha: '1100-01-01' })).toBeNull()
  })
})

describe('exportar e importar', () => {
  test('ida y vuelta', () => expect(leerPerfiles(exportarPerfiles([base]))).toEqual([base]))
  test('rechaza lo que no sirve', () => {
    expect(() => leerPerfiles('{')).toThrow('JSON')
    expect(() => leerPerfiles('{"a":1}')).toThrow('perfiles')
    expect(() => leerPerfiles(exportarPerfiles([{ ...base, lugar: { ...base.lugar, lat: 95 } }]))).toThrow('perfil 1')
  })
  test('no pisa un perfil distinto con el mismo id', () => {
    expect(combinarPerfiles([base], [base], () => '2')).toEqual([base])
    expect(combinarPerfiles([base], [{ ...base, nombre: 'Otro' }], () => '2').map((p) => p.id)).toEqual(['1', '2'])
  })
})

test('formato', () => {
  expect(textoLongitud(29.99999)).toBe('Aries 29°59′')
  expect(textoGrado(359.9999999, true)).toBe('29°59′59″')
  expect(textoDesfase(-296.2667)).toBe('−04:56:16')
  expect(leerDesfase('-05:00')).toBe(-300)
  expect(leerDesfase('+5:30')).toBe(330)
  expect(leerDesfase('hola')).toBeNull()
})

test('ciudades sin conexión', () => {
  const paises = new Intl.DisplayNames('es', { type: 'region' })
  const cs = leerCiudades(readFileSync('public/ciudades.tsv', 'utf8'), (i) => paises.of(i) ?? i)
  expect(buscarCiudades(cs, 'medellin')[0]).toMatchObject({ nombre: 'Medellín', pais: 'Colombia', zona: 'America/Bogota' })
  expect(buscarCiudades(cs, 'Bogota')[0]!.pais).toBe('Colombia')
  expect(buscarCiudades(cs, 'cartagena, españa')[0]!.pais).toBe('España')
  expect(buscarCiudades(cs, 'londres')[0]!.zona).toBe('Europe/London')
  expect(ciudadCercana(cs, 4.61, -74.08)!.zona).toBe('America/Bogota')
})
