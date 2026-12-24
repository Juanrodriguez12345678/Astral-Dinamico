import type { Swe3 } from 'swe3wasm'
import type { Modos } from './ajustes'
import { norm360 } from './angulos'
import type { Posicion, Posiciones } from './aspectos'
import type { Astro, Punto } from './catalogo'

export type Swe = Swe3

/** Astros que el motor calcula directamente; los demás se derivan. */
export type Cuerpo = Exclude<Astro, 'nodoS' | 'fortuna' | 'infortunio'>
export const CUERPOS: readonly Cuerpo[] = [
  'sol', 'luna', 'mercurio', 'venus', 'marte', 'jupiter', 'saturno', 'urano', 'neptuno', 'pluton', 'nodoN', 'lilith',
]

/** Límites de las efemérides incluidas, con un margen para derivar e interpolar. */
export const MS_MIN = Date.UTC(1200, 0, 10)
export const MS_MAX = Date.UTC(2399, 11, 20)
export const limitarMs = (ms: number) => Math.min(MS_MAX, Math.max(MS_MIN, ms))

/** Milisegundos UTC → día juliano UT1. */
export function msAJd(swe: Swe, ms: number): number {
  const f = new Date(ms)
  const r = swe.utc_to_jd(
    f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate(), f.getUTCHours(), f.getUTCMinutes(),
    f.getUTCSeconds() + f.getUTCMilliseconds() / 1000, swe.SE_GREG_CAL,
  )
  if (r.retflag === swe.ERR) throw new Error(`Fecha no válida: ${r.serr}`)
  return r.dret[1]!
}

/** Día juliano UT1 → milisegundos UTC. */
export function jdAMs(swe: Swe, jd: number): number {
  const u = swe.jdut1_to_utc(jd, swe.SE_GREG_CAL)
  return Math.round(Date.UTC(u.iyear, u.imonth - 1, u.iday, u.ihour, u.imin) + u.dsec * 1000)
}

export function idCuerpo(swe: Swe, c: Cuerpo, modos: Modos): number {
  switch (c) {
    case 'sol': return swe.SE_SUN
    case 'luna': return swe.SE_MOON
    case 'mercurio': return swe.SE_MERCURY
    case 'venus': return swe.SE_VENUS
    case 'marte': return swe.SE_MARS
    case 'jupiter': return swe.SE_JUPITER
    case 'saturno': return swe.SE_SATURN
    case 'urano': return swe.SE_URANUS
    case 'neptuno': return swe.SE_NEPTUNE
    case 'pluton': return swe.SE_PLUTO
    case 'nodoN': return modos.nodo === 'medio' ? swe.SE_MEAN_NODE : swe.SE_TRUE_NODE
    case 'lilith': return modos.lilith === 'media' ? swe.SE_MEAN_APOG : swe.SE_OSCU_APOG
  }
}

/** Posición tropical, geocéntrica y aparente. */
export function posicion(swe: Swe, jd: number, ipl: number): Posicion {
  const r = swe.calc_ut(jd, ipl, swe.SEFLG_SWIEPH | swe.SEFLG_SPEED)
  if (r.retflag === swe.ERR) throw new Error(r.serr)
  return { lon: r.xx[0]!, vel: r.xx[3]! }
}

export interface Lugar {
  lat: number
  lon: number
}

export interface Casas {
  /** Cúspides 1 a 12, en los índices 0 a 11. */
  cuspides: number[]
  ac: Posicion
  mc: Posicion
  armc: number
  /** Placidus no existe en esta latitud y se usan cúspides Porfirio. */
  porfirio: boolean
}

export function casas(swe: Swe, jd: number, lugar: Lugar): Casas {
  const r = swe.houses_ex2(jd, 0, lugar.lat, lugar.lon, 'P')
  return {
    cuspides: r.cusps.slice(1, 13),
    ac: { lon: r.ascmc[swe.SE_ASC]!, vel: r.ascmc_speed[swe.SE_ASC]! },
    mc: { lon: r.ascmc[swe.SE_MC]!, vel: r.ascmc_speed[swe.SE_MC]! },
    armc: r.ascmc[swe.SE_ARMC]!,
    porfirio: r.retflag === swe.ERR,
  }
}

const rad = Math.PI / 180

/** El Sol está bajo el horizonte geométrico. Se usa la altura real: vale también en latitudes polares. */
export function esNocturna(swe: Swe, jd: number, lugar: Lugar, armc: number, lonSol: number): boolean {
  const e = swe.calc_ut(jd, swe.SE_ECL_NUT, 0)
  if (e.retflag === swe.ERR) throw new Error(e.serr)
  const eps = e.xx[0]! * rad
  const l = lonSol * rad
  const ar = Math.atan2(Math.sin(l) * Math.cos(eps), Math.cos(l))
  const dec = Math.asin(Math.sin(l) * Math.sin(eps))
  const fi = lugar.lat * rad
  return Math.sin(fi) * Math.sin(dec) + Math.cos(fi) * Math.cos(dec) * Math.cos(armc * rad - ar) < 0
}

const suma = (x: Posicion, y: Posicion, z: Posicion): Posicion =>
  ({ lon: norm360(x.lon + y.lon - z.lon), vel: x.vel + y.vel - z.vel })

export function partes(
  ac: Posicion, p: Record<'sol' | 'luna' | 'marte' | 'saturno', Posicion>, invertir: boolean,
): { fortuna: Posicion; infortunio: Posicion } {
  return invertir
    ? { fortuna: suma(ac, p.sol, p.luna), infortunio: suma(ac, p.saturno, p.marte) }
    : { fortuna: suma(ac, p.luna, p.sol), infortunio: suma(ac, p.marte, p.saturno) }
}

function astros(swe: Swe, jd: number, modos: Modos): Record<Cuerpo | 'nodoS', Posicion> {
  const r = {} as Record<Cuerpo | 'nodoS', Posicion>
  for (const c of CUERPOS) {
    r[c] = posicion(swe, jd, idCuerpo(swe, c, modos))
    if (c === 'nodoN') r.nodoS = { lon: norm360(r.nodoN.lon + 180), vel: r.nodoN.vel }
  }
  return r
}

export interface Carta {
  ms: number
  puntos: Record<Punto, Posicion>
  casas: Casas
  nocturna: boolean
}

export function cartaNatal(swe: Swe, ms: number, lugar: Lugar, modos: Modos): Carta {
  const jd = msAJd(swe, ms)
  const p = astros(swe, jd, modos)
  const c = casas(swe, jd, lugar)
  const nocturna = esNocturna(swe, jd, lugar, c.armc, p.sol.lon)
  const opuesto = (x: Posicion): Posicion => ({ lon: norm360(x.lon + 180), vel: x.vel })
  return {
    ms, casas: c, nocturna,
    puntos: {
      ...p, ...partes(c.ac, p, modos.partes === 'secta' && nocturna),
      ac: c.ac, dc: opuesto(c.ac), mc: c.mc, ic: opuesto(c.mc),
    },
  }
}

/** Las Partes en tránsito solo se calculan si se pasa el lugar cuyo horizonte usan. */
export function transito(swe: Swe, ms: number, modos: Modos, lugar: Lugar | null): Posiciones<Astro> {
  const jd = msAJd(swe, ms)
  const p = astros(swe, jd, modos)
  if (!lugar) return p
  const c = casas(swe, jd, lugar)
  const invertir = modos.partes === 'secta' && esNocturna(swe, jd, lugar, c.armc, p.sol.lon)
  return { ...p, ...partes(c.ac, p, invertir) }
}

/** Casa (1 a 12) de una longitud según las cúspides. */
export function casaDe(cuspides: number[], lon: number): number {
  for (let i = 0; i < 12; i++) {
    const ini = cuspides[i]!
    if (norm360(lon - ini) < norm360(cuspides[(i + 1) % 12]! - ini)) return i + 1
  }
  return 12
}
