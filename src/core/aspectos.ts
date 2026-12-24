import { type AjustesAspectos, orbeNatal, orbeTransito } from './ajustes'
import { norm180 } from './angulos'
import { ANGULO, ASPECTOS, type AspectoId, type Astro, extremo, type Punto } from './catalogo'

/** tn: tránsito → natal, tt: tránsito ↔ tránsito, nn: natal ↔ natal. */
export type Capa = 'tn' | 'tt' | 'nn'

export interface Posicion {
  lon: number
  /** Grados por día. */
  vel: number
}
export type Posiciones<P extends Punto = Punto> = Partial<Record<P, Posicion>>

export interface Aspecto {
  clave: string
  capa: Capa
  a: Punto
  b: Punto
  tipo: AspectoId
  /** Distancia a la exactitud, en grados. */
  orbe: number
  orbeMax: number
  /** `null` en la capa natal, que es fija. */
  estado: 'aplicativo' | 'separativo' | null
}

export const claveAspecto = (capa: Capa, a: Punto, tipo: AspectoId, b: Punto) => `${capa}:${a}:${tipo}:${b}`

/**
 * Decide si un par admite un aspecto sin repetir la información de los ejes: conjunción a cualquiera
 * de los extremos y lo demás solo al principal. La oposición al principal equivale a la conjunción al
 * otro extremo, así que solo se usa cuando ese extremo está oculto.
 */
export function parAdmite(
  a: Punto, b: Punto, tipo: AspectoId, visibleA: (p: Punto) => boolean, visibleB: (p: Punto) => boolean,
): boolean {
  const ea = extremo(a)
  const eb = extremo(b)
  if (ea && eb) {
    // Entre dos ejes basta con el extremo principal del primero.
    if (!ea.principal) return false
    if (tipo === 'conjuncion') return true
    return eb.principal && (tipo !== 'oposicion' || !visibleB(eb.otro))
  }
  const e = ea ?? eb
  if (!e || tipo === 'conjuncion') return true
  return e.principal && (tipo !== 'oposicion' || !(ea ? visibleA : visibleB)(e.otro))
}

const mismoEje = (a: Punto, b: Punto) => a === b || (extremo(a) !== undefined && extremo(a)?.eje === extremo(b)?.eje)

function calcular(
  capa: Capa, as: Posiciones, bs: Posiciones, aj: AjustesAspectos,
  orbeMax: (tipo: AspectoId, a: Punto, b: Punto) => number,
): Aspecto[] {
  const claves = Object.keys(as) as Punto[]
  const otras = Object.keys(bs) as Punto[]
  const interna = capa !== 'tn'
  const enA = (p: Punto) => as[p] !== undefined
  const enB = (p: Punto) => bs[p] !== undefined
  const tipos = ASPECTOS.filter((t) => aj.aspectos[t].activo)
  const res: Aspecto[] = []
  claves.forEach((a, i) => {
    const pa = as[a]!
    for (let j = interna ? i + 1 : 0; j < otras.length; j++) {
      const b = otras[j]!
      if (interna && mismoEje(a, b)) continue
      const pb = bs[b]!
      const d = norm180(pa.lon - pb.lon)
      const sep = Math.abs(d)
      for (const tipo of tipos) {
        const desvio = sep - ANGULO[tipo]
        const max = orbeMax(tipo, a, b)
        if (Math.abs(desvio) > max || !parAdmite(a, b, tipo, enA, enB)) continue
        const velSep = (d < 0 ? -1 : 1) * (pa.vel - pb.vel)
        res.push({
          clave: claveAspecto(capa, a, tipo, b), capa, a, b, tipo, orbe: Math.abs(desvio), orbeMax: max,
          estado: capa === 'nn' ? null : desvio * velSep < 0 ? 'aplicativo' : 'separativo',
        })
      }
    }
  })
  return res.sort((x, y) => x.orbe - y.orbe)
}

export function aspectosTransitoNatal(transito: Posiciones<Astro>, natal: Posiciones, aj: AjustesAspectos): Aspecto[] {
  // Los puntos natales están fijos: su velocidad natal no interviene.
  const fijos: Posiciones = {}
  for (const p of Object.keys(natal) as Punto[]) fijos[p] = { lon: natal[p]!.lon, vel: 0 }
  return calcular('tn', transito, fijos, aj, (tipo, a) => orbeTransito(aj, tipo, a as Astro))
}

export function aspectosTransito(transito: Posiciones<Astro>, aj: AjustesAspectos): Aspecto[] {
  return calcular('tt', transito, transito, aj, (tipo, a, b) => orbeTransito(aj, tipo, a as Astro, b as Astro))
}

export function aspectosNatales(natal: Posiciones, aj: AjustesAspectos): Aspecto[] {
  return calcular('nn', natal, natal, aj, (tipo, a, b) => orbeNatal(aj, tipo, a, b))
}
