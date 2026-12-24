import { DateTime } from 'luxon'
import type { Escala } from './estado'

export const enZona = (ms: number, zona: string) => DateTime.fromMillis(ms, { zone: zona, locale: 'es' })
export const textoFecha = (ms: number, zona: string) => enZona(ms, zona).toFormat('d LLL yyyy, HH:mm')

export interface Marca {
  ms: number
  texto: string | null
}

/** Marcas de una regla entre dos instantes, según lo que dura. */
export function marcas(desde: number, hasta: number, zona: string): Marca[] {
  const dias = (hasta - desde) / 86_400_000
  const res: Marca[] = []
  const recorrer = (unidad: 'hour' | 'day' | 'month' | 'year', texto: (d: DateTime) => string | null) => {
    const ini = enZona(desde, zona).startOf(unidad)
    for (let i = 0; i < 400; i++) {
      const d = ini.plus({ [unidad]: i })
      const ms = d.toMillis()
      if (ms > hasta) break
      if (ms >= desde) res.push({ ms, texto: texto(d) })
    }
  }
  if (dias <= 2) recorrer('hour', (d) => (d.hour === 0 ? d.toFormat('d LLL') : d.hour % 3 === 0 ? d.toFormat('HH:mm') : null))
  else if (dias <= 100) {
    const cada = dias <= 35 ? 5 : 10
    recorrer('day', (d) => (d.day === 1 ? d.toFormat('LLL') : d.day % cada === 0 && d.day < 30 ? String(d.day) : null))
  } else if (dias <= 800) recorrer('month', (d) => (d.month === 1 ? d.toFormat('yyyy') : dias > 400 && d.month % 2 === 0 ? null : d.toFormat('LLL')))
  else recorrer('year', (d) => (dias < 5500 || d.year % 5 === 0 ? d.toFormat('yyyy') : null))
  return res
}

/** Lo que avanza una flecha del teclado en cada escala. */
export function pasoTeclado(ms: number, escala: Escala, dir: 1 | -1, zona: string): number {
  const d = enZona(ms, zona)
  const salto = { dia: { minutes: 10 }, mes: { days: 1 }, anio: { days: 1 }, decada: { months: 1 } }[escala]
  return (dir > 0 ? d.plus(salto) : d.minus(salto)).toMillis()
}
