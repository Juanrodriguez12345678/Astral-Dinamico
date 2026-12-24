import { DateTime } from 'luxon'
import { z } from 'zod'
import { type Consulta, cabeEnRango, exactaDesde, type Fila, filaAMs, filasDeAstro, Muestras } from '../../src/core/busqueda'
import { ASPECTOS, type AspectoId, type Astro, ASTROS_BUSCABLES, NOMBRE, NOMBRE_ASPECTO, type Punto, PUNTOS } from '../../src/core/catalogo'
import { MS_MAX, MS_MIN, msAJd, type Swe } from '../../src/core/motor'
import { enOrbe, leerTn, textoInstante, textoNatal, type Vista } from '../../src/core/vista'
import { enZona } from '../../src/tiempo'

const DIA = 86_400_000
const MAX_FILAS = 120

export type Mover = { ms: number; clave: string | null }
/** Un fallo que el modelo puede corregir. */
export class ErrorHerramienta extends Error {}

export const iso = (ms: number, zona: string) => enZona(Math.round(ms / 60_000) * 60_000, zona).toFormat("yyyy-MM-dd'T'HH:mm")

export function leerFecha(t: string, zona: string): number {
  // Una fecha sin hora se toma a mediodía.
  const d = DateTime.fromISO(/^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t}T12:00` : t, { zone: zona })
  if (!d.isValid) throw new ErrorHerramienta(`Fecha no válida: «${t}». Usa AAAA-MM-DD o AAAA-MM-DDTHH:MM.`)
  const ms = d.toMillis()
  if (ms < MS_MIN || ms > MS_MAX) throw new ErrorHerramienta('Las efemérides cubren de 1200 a 2399.')
  return ms
}

const fecha = z.string().max(40).describe('AAAA-MM-DD o AAAA-MM-DDTHH:MM, en la zona horaria de la pantalla')
const filtros = {
  astros: z.array(z.enum(ASTROS_BUSCABLES as [Astro, ...Astro[]])).optional().describe('Astros en tránsito. Por defecto, los del filtro de la línea de tiempo'),
  aspectos: z.array(z.enum(ASPECTOS)).optional().describe('Por defecto, los del filtro'),
  puntos: z.array(z.enum(PUNTOS)).optional().describe('Puntos natales. Por defecto, los del filtro'),
}
export const ENTRADAS = {
  consultar_fecha: { fecha, entre_transitos: z.boolean().optional().describe('Incluir también aspectos entre astros en tránsito') },
  buscar_transitos: { desde: fecha, hasta: fecha, ...filtros },
  proximo_exacto: { desde: fecha.optional().describe('Por defecto, la fecha de la pantalla'), direccion: z.enum(['siguiente', 'anterior']), ...filtros },
  mover_carta: { fecha, aspecto: z.string().max(80).optional().describe('Clave tn:astro:tipo:punto del aspecto que se resalta') },
}
export const DESCRIPCIONES: Record<keyof typeof ENTRADAS, string> = {
  consultar_fecha: 'Posiciones en tránsito y aspectos activos en una fecha cualquiera. No mueve la carta en pantalla.',
  buscar_transitos: 'Tránsitos → natal de un rango (máximo 10 años): cuándo entra en orbe cada uno, cuándo es exacto y cuándo sale. Es lo que muestra la línea de tiempo. La Luna solo admite rangos de hasta 3 meses, y de Sol a Marte, hasta 2 años.',
  proximo_exacto: 'Primer tránsito → natal exacto después o antes de una fecha, hasta 10 años.',
  mover_carta: 'Mueve la rueda y las tablas que ve la persona a una fecha y, si se indica, resalta un aspecto. Devuelve lo que queda en pantalla.',
}
type Entrada<K extends keyof typeof ENTRADAS> = z.infer<z.ZodObject<(typeof ENTRADAS)[K]>>
type Filtros = { astros?: Astro[] | undefined; aspectos?: AspectoId[] | undefined; puntos?: Punto[] | undefined }

/** Herramientas de un turno. `mover_carta` cambia la vista: lo siguiente se consulta sobre la nueva fecha. */
export function crearHerramientas(swe: Swe, muestras: Muestras, vista: Vista, mover: (m: Mover) => void) {
  const consulta = (f: Filtros): Consulta => {
    const natal = (f.puntos ?? vista.filtro.puntos).map((punto) => ({ punto, lon: vista.natal[punto].lon }))
    const q = { astros: f.astros ?? vista.filtro.astros, aspectos: f.aspectos ?? vista.filtro.aspectos, natal, ajustes: vista.orbes, modos: vista.modos }
    if (!q.astros.length || !q.aspectos.length || !natal.length) {
      throw new ErrorHerramienta('El filtro de la pantalla está vacío. Indica astros, aspectos y puntos.')
    }
    return q
  }
  const textoFila = (f: Fila) => {
    const d = (ms: number) => iso(ms, vista.zona)
    const tramos = f.tramos.map((t) => `${t.abiertoInicio ? 'ya en orbe al empezar' : `entra ${d(t.inicio)}`}, ${t.abiertoFin ? 'sigue en orbe al terminar' : `sale ${d(t.fin)}`}`)
    return `- ${NOMBRE[f.astro]} ${NOMBRE_ASPECTO[f.tipo]} ${NOMBRE[f.punto]} [${f.clave}]: ${f.exactas.length ? `exacto ${f.exactas.map(d).join(' y ')}` : 'no llega a ser exacto en el rango'}; ${tramos.join(' | ')}`
  }
  return {
    consultar_fecha(e: Entrada<'consultar_fecha'>): string {
      const ms = leerFecha(e.fecha, vista.zona)
      return `${iso(ms, vista.zona)} (${vista.zona})\n${textoInstante(swe, vista, ms, e.entre_transitos)}`
    },
    buscar_transitos(e: Entrada<'buscar_transitos'>): string {
      const desde = leerFecha(e.desde, vista.zona)
      const hasta = leerFecha(e.hasta, vista.zona)
      const dias = (hasta - desde) / DIA
      if (dias <= 0) throw new ErrorHerramienta('La fecha final debe ser posterior a la inicial.')
      if (dias > 3660) throw new ErrorHerramienta('El rango máximo es de 10 años.')
      const q = consulta(e)
      const fuera = q.astros.filter((a) => !cabeEnRango(a, dias))
      q.astros = q.astros.filter((a) => cabeEnRango(a, dias))
      const jd0 = msAJd(swe, desde)
      const jd1 = msAJd(swe, hasta)
      const primera = (f: Fila) => f.exactas[0] ?? f.tramos[0]!.inicio
      const filas = q.astros.flatMap((a) => filasDeAstro(swe, muestras, q, a, jd0, jd1)).map((f) => filaAMs(swe, f)).sort((a, b) => primera(a) - primera(b))
      const res = [`${filas.length} tránsitos entre ${iso(desde, vista.zona)} y ${iso(hasta, vista.zona)} (${vista.zona})`]
      if (fuera.length) res.push(`Sin ${fuera.map((a) => NOMBRE[a]).join(', ')}: el rango es demasiado largo para esos astros.`)
      if (filas.length > MAX_FILAS) res.push(`Se muestran los ${MAX_FILAS} primeros; acota el rango o los filtros para ver el resto.`)
      return [...res, ...filas.slice(0, MAX_FILAS).map(textoFila)].join('\n')
    },
    proximo_exacto(e: Entrada<'proximo_exacto'>): string {
      const desde = e.desde ? leerFecha(e.desde, vista.zona) : vista.ms
      const pasos = exactaDesde(swe, muestras, consulta(e), desde, e.direccion === 'siguiente' ? 1 : -1)
      let r = pasos.next()
      while (!r.done) r = pasos.next()
      if (!r.value) return 'No hay ninguno en 10 años con esos filtros.'
      const { astro, tipo, punto } = leerTn(r.value.clave)!
      return `${NOMBRE[astro]} ${NOMBRE_ASPECTO[tipo]} ${NOMBRE[punto]} [${r.value.clave}]: exacto ${iso(r.value.ms, vista.zona)} (${vista.zona})`
    },
    mover_carta(e: Entrada<'mover_carta'>): string {
      const ms = leerFecha(e.fecha, vista.zona)
      const avisos: string[] = []
      if (e.aspecto) {
        const c = leerTn(e.aspecto)
        if (!c) throw new ErrorHerramienta('Clave de aspecto no válida. Usa una tn:… devuelta por otra herramienta.')
        if (!enOrbe(swe, vista, e.aspecto, ms)) throw new ErrorHerramienta('Ese aspecto no está en orbe en esa fecha. La carta no se movió.')
        if (!vista.visibles.transito.includes(c.astro) || !vista.visibles.natal.includes(c.punto) || !vista.orbes.aspectos[c.tipo].activo) {
          avisos.push('Aviso: ese astro, punto o tipo de aspecto está oculto en la pantalla, así que no se verá resaltado.')
        }
        vista.capas.tn = true
      }
      vista.ms = ms
      vista.partes = {}
      vista.foco = e.aspecto ? `a:${e.aspecto}` : vista.foco
      mover({ ms, clave: e.aspecto ?? null })
      return [`La carta quedó en ${iso(ms, vista.zona)} (${vista.zona}).`, ...avisos, textoInstante(swe, vista, ms)].join('\n')
    },
  }
}

/** Lo que acompaña a cada pregunta. La carta natal solo se repite si cambió. */
export function contexto(swe: Swe, v: Vista, natalPrevio: string | null, ahora: number): { texto: string; natal: string } {
  const natal = textoNatal(v)
  const partes = [
    `Hoy: ${iso(ahora, v.zona)}. Zona de todas las fechas: ${v.zona}.`,
    natal === natalPrevio ? 'La carta natal no ha cambiado.' : natal,
    `TRÁNSITOS EN PANTALLA: ${iso(v.ms, v.zona)}`, textoInstante(swe, v, v.ms),
    `Filtro de la línea de tiempo: astros ${v.filtro.astros.join(', ') || 'ninguno'}; aspectos ${v.filtro.aspectos.join(', ') || 'ninguno'}; puntos natales ${v.filtro.puntos.join(', ') || 'ninguno'}.`,
  ]
  if (v.foco) partes.push(`Fijado en pantalla: ${v.foco} (a: aspecto, n: punto natal, t: astro en tránsito).`)
  return { texto: partes.join('\n\n'), natal }
}
