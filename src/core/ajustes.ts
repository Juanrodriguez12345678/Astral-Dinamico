import type { AspectoId, Astro, Punto } from './catalogo'

export interface Modos {
  nodo: 'verdadero' | 'medio'
  lilith: 'verdadera' | 'media'
  /** `fija`: día = noche. `secta`: las cartas nocturnas invierten la fórmula. */
  partes: 'fija' | 'secta'
}

export interface OrbeAspecto {
  activo: boolean
  natalLuz: number
  natalDemas: number
  /** Máximo en tránsito; `null` deja solo el orbe del astro. */
  topeTransito: number | null
}

export type GrupoOrbe = 'personales' | 'lentos' | 'puntos'

export interface AjustesAspectos {
  aspectos: Record<AspectoId, OrbeAspecto>
  orbeTransito: Record<GrupoOrbe, number>
}

export const MODOS_INICIALES: Modos = { nodo: 'verdadero', lilith: 'verdadera', partes: 'fija' }

const orbe = (natalLuz: number, natalDemas: number, topeTransito: number | null = null): OrbeAspecto =>
  ({ activo: true, natalLuz, natalDemas, topeTransito })

export const ASPECTOS_INICIALES: AjustesAspectos = {
  aspectos: {
    conjuncion: orbe(8, 6), semisextil: orbe(2, 2, 1), semicuadratura: orbe(2, 2, 1), sextil: orbe(4, 4),
    cuadratura: orbe(8, 6), trigono: orbe(8, 6), quincuncio: orbe(3, 3, 1), oposicion: orbe(8, 6),
  },
  orbeTransito: { personales: 3, lentos: 2, puntos: 1 },
}

export function grupoOrbe(a: Astro): GrupoOrbe {
  if (a === 'sol' || a === 'mercurio' || a === 'venus' || a === 'marte') return 'personales'
  if (a === 'jupiter' || a === 'saturno' || a === 'urano' || a === 'neptuno' || a === 'pluton') return 'lentos'
  return 'puntos'
}

export function orbeNatal(aj: AjustesAspectos, asp: AspectoId, a: Punto, b: Punto): number {
  const luz = a === 'sol' || a === 'luna' || b === 'sol' || b === 'luna'
  return luz ? aj.aspectos[asp].natalLuz : aj.aspectos[asp].natalDemas
}

/** Orbe de un tránsito a un punto natal o, con `b`, entre dos astros en tránsito (el menor). */
export function orbeTransito(aj: AjustesAspectos, asp: AspectoId, a: Astro, b: Astro = a): number {
  return Math.min(
    aj.orbeTransito[grupoOrbe(a)],
    aj.orbeTransito[grupoOrbe(b)],
    aj.aspectos[asp].topeTransito ?? Infinity,
  )
}
