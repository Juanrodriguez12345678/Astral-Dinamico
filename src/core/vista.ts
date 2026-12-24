import type { AjustesAspectos, Modos } from './ajustes'
import { orbeTransito } from './ajustes'
import { norm180 } from './angulos'
import { type Aspecto, aspectosNatales, aspectosTransito, aspectosTransitoNatal, type Capa, type Posiciones } from './aspectos'
import { ANGULO, ASPECTOS, type AspectoId, type Astro, ASTROS_BUSCABLES, EJES, NOMBRE, NOMBRE_ASPECTO, type Punto, PUNTOS } from './catalogo'
import { textoLongitud, textoOrbe } from './formato'
import { casaDe, type Swe, transito } from './motor'

/** Lo que se ve en pantalla, tal como lo recibe el agente. No incluye nombre ni lugar de nacimiento. */
export interface Vista {
  /** Instante del tránsito. */
  ms: number
  /** Zona IANA en la que se muestran las fechas. */
  zona: string
  natal: Record<Punto, { lon: number; vel: number }>
  cuspides: number[]
  modos: Modos
  orbes: AjustesAspectos
  capas: Record<Capa, boolean>
  visibles: { natal: Punto[]; transito: Astro[] }
  filtro: { astros: Astro[]; aspectos: AspectoId[]; puntos: Punto[] }
  /** Fortuna e Infortunio en tránsito, que dependen del lugar; solo en la escala Día. */
  partes: Posiciones<'fortuna' | 'infortunio'>
  /** Astro o aspecto fijado. */
  foco: string | null
}

export function elegir<P extends Punto>(pos: Posiciones<P>, visibles: readonly P[]): Posiciones<P> {
  const r: Posiciones<P> = {}
  for (const p of visibles) if (pos[p]) r[p] = pos[p]
  return r
}

export interface Tn {
  astro: Astro
  tipo: AspectoId
  punto: Punto
}
/** Lee una clave `tn:astro:tipo:punto`; `null` si no es válida. */
export function leerTn(clave: string): Tn | null {
  const [capa, astro, tipo, punto, ...resto] = clave.split(':')
  if (capa !== 'tn' || resto.length || !(ASTROS_BUSCABLES as readonly string[]).includes(astro ?? '')) return null
  if (!(ASPECTOS as readonly string[]).includes(tipo ?? '') || !(PUNTOS as readonly string[]).includes(punto ?? '')) return null
  return { astro: astro as Astro, tipo: tipo as AspectoId, punto: punto as Punto }
}

/** Comprueba con el motor que un tránsito → natal está en orbe en ese instante. */
export function enOrbe(swe: Swe, v: Pick<Vista, 'natal' | 'modos' | 'orbes'>, clave: string, ms: number): boolean {
  const c = leerTn(clave)
  if (!c) return false
  const sep = Math.abs(norm180(transito(swe, ms, v.modos, null)[c.astro]!.lon - v.natal[c.punto].lon))
  return Math.abs(sep - ANGULO[c.tipo]) <= orbeTransito(v.orbes, c.tipo, c.astro) + 1e-6
}

const linea = (a: Aspecto) =>
  `- ${NOMBRE[a.a]} ${NOMBRE_ASPECTO[a.tipo]} ${NOMBRE[a.b]}: orbe ${textoOrbe(a.orbe)}${a.estado ? `, ${a.estado}` : ''} [${a.clave}]`
const lista = (as: Aspecto[]) => (as.length ? as.map(linea) : ['- ninguno en orbe'])
const oculta = (si: boolean) => (si ? '' : ' (capa oculta en pantalla)')

/** Carta natal: no depende de la fecha del tránsito. */
export function textoNatal(v: Vista): string {
  const eje = (p: Punto) => (EJES as readonly Punto[]).includes(p)
  return [
    'CARTA NATAL',
    ...PUNTOS.map((p) => {
      const x = v.natal[p]
      return `- ${NOMBRE[p]} [${p}]: ${textoLongitud(x.lon)}${eje(p) ? '' : `, casa ${casaDe(v.cuspides, x.lon)}`}${!eje(p) && p !== 'fortuna' && p !== 'infortunio' && x.vel < 0 ? ', retrógrado' : ''}${v.visibles.natal.includes(p) ? '' : ' (oculto)'}`
    }),
    `Cúspides: ${v.cuspides.map((c, i) => `${i + 1} ${textoLongitud(c)}`).join(' · ')}`,
    `Aspectos natal ↔ natal${oculta(v.capas.nn)}:`,
    ...lista(aspectosNatales(elegir(v.natal, v.visibles.natal), v.orbes)),
  ].join('\n')
}

/** Tránsitos en un instante, con los mismos puntos visibles y orbes que la pantalla. */
export function textoInstante(swe: Swe, v: Vista, ms: number, conTt = v.capas.tt): string {
  const todos: Posiciones<Astro> = { ...transito(swe, ms, v.modos, null), ...(ms === v.ms ? v.partes : {}) }
  const pos = elegir<Astro>(todos, v.visibles.transito)
  const res = [
    'Posiciones en tránsito (casas natales):',
    ...(Object.keys(todos) as Astro[]).map((p) => {
      const x = todos[p]!
      const retro = p !== 'fortuna' && p !== 'infortunio' && x.vel < 0
      return `- ${NOMBRE[p]} [${p}]: ${textoLongitud(x.lon)}, casa ${casaDe(v.cuspides, x.lon)}${retro ? ', retrógrado' : ''}${v.visibles.transito.includes(p) ? '' : ' (oculto)'}`
    }),
    `Aspectos tránsito → natal${oculta(v.capas.tn)}:`,
    ...lista(aspectosTransitoNatal(pos, elegir(v.natal, v.visibles.natal), v.orbes)),
  ]
  if (conTt) res.push(`Aspectos tránsito ↔ tránsito${oculta(v.capas.tt)}:`, ...lista(aspectosTransito(pos, v.orbes)))
  return res.join('\n')
}
