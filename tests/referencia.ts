import initSwe3 from 'swe3wasm'
import { ASPECTOS_INICIALES, MODOS_INICIALES, type Modos } from '../src/core/ajustes'
import { cartaNatal } from '../src/core/motor'
import type { Punto } from '../src/core/catalogo'

/** Carta de los criterios de aceptación. Es inventada: no uses aquí la de una persona real. */
export const swe = await initSwe3()
export const NACIMIENTO = Date.UTC(1986, 0, 1, 5)
export const LUGAR = { lat: 4.61, lon: -74.08 }
export const carta = (m: Partial<Modos> = {}) => cartaNatal(swe, NACIMIENTO, LUGAR, { ...MODOS_INICIALES, ...m })
export const aj = ASPECTOS_INICIALES
export const modos = MODOS_INICIALES
export const objetivos = () => {
  const p = carta().puntos
  return (Object.keys(p) as Punto[]).map((punto) => ({ punto, lon: p[punto].lon }))
}
