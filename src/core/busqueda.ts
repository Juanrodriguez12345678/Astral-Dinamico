import { type AjustesAspectos, grupoOrbe, type Modos, orbeTransito } from './ajustes'
import { norm180 } from './angulos'
import { claveAspecto, parAdmite } from './aspectos'
import { ANGULO, type AspectoId, type Astro, type Punto } from './catalogo'
import { type Cuerpo, idCuerpo, jdAMs, limitarMs, msAJd, posicion, type Swe } from './motor'

/*
 * Búsqueda de tránsitos exactos y de entradas y salidas de orbe.
 *
 * Cada astro se muestrea una vez, con longitud y velocidad, y entre muestras se interpola con un cúbico
 * de Hermite. El tramo se parte en sus estaciones (raíces de la derivada), de modo que en cada segmento
 * la longitud es monótona y un cambio de signo en los extremos encuentra todos los cruces, incluidos los
 * breves junto a una estación. La longitud es continua (sin saltos en 0° Aries), así que ±180° no
 * produce cruces falsos.
 */

/** Paso en días. Con él, el error de la interpolación queda muy por debajo de 0,01″. */
export function paso(c: Cuerpo): number {
  if (c === 'luna' || c === 'nodoN' || c === 'lilith') return 0.25
  if (c === 'sol' || c === 'mercurio' || c === 'venus' || c === 'marte') return 0.5
  return 1
}

const BLOQUE = 64

/** Muestras reutilizables, por cuerpo y bloque de fechas. La rejilla es absoluta: repetir una búsqueda da lo mismo. */
export class Muestras {
  private bloques = new Map<string, Float64Array>()
  private swe: Swe
  constructor(swe: Swe) {
    this.swe = swe
  }

  /** Longitud y velocidad en el nodo `i` de la rejilla (jd = i · paso). */
  leer(ipl: number, h: number, i: number): [number, number] {
    const n = Math.floor(i / BLOQUE)
    const clave = `${ipl}:${n}`
    let b = this.bloques.get(clave)
    if (!b) {
      if (this.bloques.size > 20_000) this.bloques.clear()
      b = new Float64Array(BLOQUE * 2)
      for (let k = 0; k < BLOQUE; k++) {
        const p = posicion(this.swe, (n * BLOQUE + k) * h, ipl)
        b[2 * k] = p.lon
        b[2 * k + 1] = p.vel
      }
      this.bloques.set(clave, b)
    }
    const k = i - n * BLOQUE
    return [b[2 * k]!, b[2 * k + 1]!]
  }
}

/** Segmento monótono: cúbico a·u³ + b·u² + c·u + d, con u en [u0, u1] y t = t0 + u·h. */
interface Segmento {
  t0: number
  h: number
  c3: number
  c2: number
  c1: number
  c0: number
  u0: number
  u1: number
  y0: number
  y1: number
}

const evaluar = (s: Segmento, u: number) => ((s.c3 * u + s.c2) * u + s.c1) * u + s.c0

function raicesEnUnidad(a: number, b: number, c: number): number[] {
  // a·u² + b·u + c = 0, con la forma estable de la fórmula cuadrática.
  const disc = b * b - 4 * a * c
  if (disc <= 0) return []
  const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(disc))
  const r = [q / a, c / q].filter((u) => u > 0 && u < 1)
  return r.sort((x, y) => x - y)
}

export function trayectoria(m: Muestras, ipl: number, h: number, jd0: number, jd1: number): Segmento[] {
  const res: Segmento[] = []
  const i0 = Math.floor(jd0 / h)
  const i1 = Math.ceil(jd1 / h)
  let [lon, vel] = m.leer(ipl, h, i0)
  for (let i = i0; i < i1; i++) {
    const [cruda, vel2] = m.leer(ipl, h, i + 1)
    const lon2 = cruda + 360 * Math.round((lon + (h * (vel + vel2)) / 2 - cruda) / 360)
    const m0 = vel * h
    const m1 = vel2 * h
    const base = {
      t0: i * h, h, c0: lon, c1: m0,
      c2: 3 * (lon2 - lon) - 2 * m0 - m1, c3: 2 * (lon - lon2) + m0 + m1, u0: 0, u1: 1, y0: 0, y1: 0,
    }
    const ini = Math.max(0, (jd0 - base.t0) / h)
    const fin = Math.min(1, (jd1 - base.t0) / h)
    const cortes = [ini, ...raicesEnUnidad(3 * base.c3, 2 * base.c2, base.c1).filter((u) => u > ini && u < fin), fin]
    for (let k = 0; k + 1 < cortes.length; k++) {
      const s: Segmento = { ...base, u0: cortes[k]!, u1: cortes[k + 1]! }
      if (s.u1 <= s.u0) continue
      s.y0 = evaluar(s, s.u0)
      s.y1 = evaluar(s, s.u1)
      res.push(s)
    }
    lon = lon2
    vel = vel2
  }
  return res
}

/** Instante en que el segmento cruza `nivel`; los extremos ya tienen signos distintos. */
function cruce(s: Segmento, nivel: number): number {
  let lo = s.u0
  let hi = s.u1
  const negLo = s.y0 < nivel
  let u = lo + ((hi - lo) * (nivel - s.y0)) / (s.y1 - s.y0)
  for (let k = 0; k < 60; k++) {
    const y = evaluar(s, u) - nivel
    if (y < 0 === negLo) lo = u
    else hi = u
    const d = (3 * s.c3 * u + 2 * s.c2) * u + s.c1
    let sig = u - y / d
    if (!(sig > lo && sig < hi)) sig = (lo + hi) / 2
    if (Math.abs(sig - u) < 1e-11 || hi - lo < 1e-11) return s.t0 + sig * s.h
    u = sig
  }
  return s.t0 + u * s.h
}

/**
 * Ajusta un cruce con el motor. Hace falta cuando un astro pasa junto al Sol: la curvatura de la luz lo
 * desplaza hasta unos 2″ durante horas, algo que las muestras diarias no ven (en Urano, 17 minutos).
 */
function refinar(swe: Swe, ipl: number, t0: number, nivel: number, sube: boolean): number {
  let mejor = t0
  let error = Infinity
  let t = t0
  for (let k = 0; k < 8; k++) {
    const p = posicion(swe, t, ipl)
    const f = norm180(p.lon - nivel)
    // Junto a una estación no se pasa al cruce del otro lado.
    if (p.vel > 0 !== sube || Math.abs(f) >= error) break
    mejor = t
    error = Math.abs(f)
    if (error < 1e-9) break
    t -= f / p.vel
    if (Math.abs(t - t0) > MARGEN) break
  }
  return mejor
}
/** Días que puede moverse una fecha al refinarla. */
const MARGEN = 0.25

const cruza = (s: Segmento, nivel: number) => s.y0 < nivel !== s.y1 < nivel

export interface Objetivo {
  punto: Punto
  lon: number
}

export interface Tramo {
  inicio: number
  fin: number
  /** Ya estaba en orbe al empezar el rango, o sigue en orbe al terminar. */
  abiertoInicio: boolean
  abiertoFin: boolean
}

/** Un tránsito → natal con su aspecto. Las fechas son días julianos UT1. */
export interface Fila {
  clave: string
  astro: Astro
  tipo: AspectoId
  punto: Punto
  tramos: Tramo[]
  exactas: number[]
}

export interface Consulta {
  astros: Astro[]
  aspectos: AspectoId[]
  natal: Objetivo[]
  ajustes: AjustesAspectos
  modos: Modos
}

/** Longitudes en las que el astro forma el aspecto, dentro del recorrido [min, max]. */
function niveles(base: number, tipo: AspectoId, min: number, max: number, orbe: number): number[] {
  const ang = ANGULO[tipo]
  const res: number[] = []
  for (const x of ang === 0 || ang === 180 ? [base + ang] : [base + ang, base - ang]) {
    for (let k = Math.ceil((min - orbe - x) / 360); x + 360 * k <= max + orbe; k++) res.push(x + 360 * k)
  }
  return res
}

const extremos = (segs: Segmento[]) => {
  let min = Infinity
  let max = -Infinity
  for (const s of segs) {
    min = Math.min(min, s.y0, s.y1)
    max = Math.max(max, s.y0, s.y1)
  }
  return [min, max] as const
}

const cuerpoDe = (a: Astro): Cuerpo => (a === 'nodoS' ? 'nodoN' : (a as Cuerpo))

function* combinaciones(q: Consulta, astro: Astro) {
  const enT = (p: Punto) => q.astros.includes(p as Astro)
  const enN = (p: Punto) => q.natal.some((o) => o.punto === p)
  for (const o of q.natal) {
    for (const tipo of q.aspectos) if (parAdmite(astro, o.punto, tipo, enT, enN)) yield { o, tipo }
  }
}

function segmentosDe(swe: Swe, m: Muestras, q: Consulta, astro: Astro, jd0: number, jd1: number) {
  const c = cuerpoDe(astro)
  // El Nodo Sur es el Norte + 180°: se desplaza el objetivo, no la trayectoria.
  const ipl = idCuerpo(swe, c, q.modos)
  return { ipl, segs: trayectoria(m, ipl, paso(c), jd0, jd1), giro: astro === 'nodoS' ? 180 : 0 }
}

/** Todos los tránsitos de un astro que tocan el orbe en el rango. */
export function filasDeAstro(swe: Swe, m: Muestras, q: Consulta, astro: Astro, jd0: number, jd1: number): Fila[] {
  const { ipl, segs, giro } = segmentosDe(swe, m, q, astro, jd0, jd1)
  const [min, max] = extremos(segs)
  const filas: Fila[] = []
  for (const { o, tipo } of combinaciones(q, astro)) {
    const orbe = orbeTransito(q.ajustes, tipo, astro)
    const tramos: Tramo[] = []
    const exactas: number[] = []
    for (const nivel of niveles(o.lon + giro, tipo, min, max, orbe)) {
      let abierto: Tramo | null = null
      if (Math.abs(segs[0]!.y0 - nivel) <= orbe) {
        abierto = { inicio: jd0, fin: jd1, abiertoInicio: true, abiertoFin: true }
        tramos.push(abierto)
      }
      for (const s of segs) {
        const sube = s.y1 > s.y0
        const borde = sube ? orbe : -orbe
        if (cruza(s, nivel - borde) && !abierto) {
          abierto = { inicio: cruce(s, nivel - borde), fin: jd1, abiertoInicio: false, abiertoFin: true }
          tramos.push(abierto)
        }
        if (cruza(s, nivel)) exactas.push(refinar(swe, ipl, cruce(s, nivel), nivel, sube))
        if (cruza(s, nivel + borde) && abierto) {
          abierto.fin = cruce(s, nivel + borde)
          abierto.abiertoFin = false
          abierto = null
        }
      }
    }
    if (tramos.length === 0) continue
    tramos.sort((x, y) => x.inicio - y.inicio)
    exactas.sort((x, y) => x - y)
    filas.push({ clave: claveAspecto('tn', astro, tipo, o.punto), astro, tipo, punto: o.punto, tramos, exactas })
  }
  return filas
}

export interface Exacta {
  clave: string
  jd: number
}

/** Primer aspecto exacto de `[jd0, jd1]`, o el último si `dir` es −1. */
export function exactaEnRango(
  swe: Swe, m: Muestras, q: Consulta, jd0: number, jd1: number, dir: 1 | -1,
): Exacta | null {
  let mejor: Exacta | null = null
  for (const astro of q.astros) {
    // Con margen: al refinarla, una fecha puede entrar o salir del rango.
    const { ipl, segs, giro } = segmentosDe(swe, m, q, astro, jd0 - MARGEN, jd1 + MARGEN)
    const [min, max] = extremos(segs)
    for (const { o, tipo } of combinaciones(q, astro)) {
      for (const nivel of niveles(o.lon + giro, tipo, min, max, 0)) {
        for (const s of segs) {
          if (!cruza(s, nivel)) continue
          const jd = refinar(swe, ipl, cruce(s, nivel), nivel, s.y1 > s.y0)
          if (jd < jd0 || jd > jd1) continue
          if (!mejor || (jd - mejor.jd) * dir < 0) mejor = { clave: claveAspecto('tn', astro, tipo, o.punto), jd }
        }
      }
    }
  }
  return mejor
}

/** Ventanas crecientes, en días, hasta 10 años: lo habitual es encontrar algo en la primera. */
export const VENTANAS = [60, 365, 1461, 3653]

/** La Luna, hasta 3 meses; de Sol a Marte, hasta 2 años. Más allá serían cientos de barras ilegibles. */
export const cabeEnRango = (a: Astro, dias: number) => (a === 'luna' ? dias <= 93 : grupoOrbe(a) === 'personales' ? dias <= 732 : true)

/** Pasa las fechas de una fila de días julianos a milisegundos UTC. */
export const filaAMs = (swe: Swe, f: Fila): Fila => ({
  ...f, exactas: f.exactas.map((jd) => jdAMs(swe, jd)),
  tramos: f.tramos.map((t) => ({ ...t, inicio: jdAMs(swe, t.inicio), fin: jdAMs(swe, t.fin) })),
})

/** Exacta siguiente o anterior a un instante, hasta 10 años. Hace una pausa antes de cada ventana, para poder cancelar. */
export function* exactaDesde(
  swe: Swe, m: Muestras, q: Consulta, desde: number, dir: 1 | -1,
): Generator<void, { clave: string; ms: number } | null> {
  // Un segundo de margen para no volver a encontrar el instante actual.
  const origen = msAJd(swe, limitarMs(desde + dir * 1000))
  const limite = msAJd(swe, limitarMs(dir > 0 ? Infinity : -Infinity))
  let previo = 0
  for (const dias of VENTANAS) {
    yield
    const acotar = (d: number) => (dir > 0 ? Math.min(limite, origen + d) : Math.max(limite, origen - d))
    const a = acotar(previo)
    const b = acotar(dias)
    if (a === b) break
    const e = exactaEnRango(swe, m, q, Math.min(a, b), Math.max(a, b), dir)
    if (e) return { clave: e.clave, ms: jdAMs(swe, e.jd) }
    previo = dias
  }
  return null
}
