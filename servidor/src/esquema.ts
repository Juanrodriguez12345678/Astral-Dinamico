import { z } from 'zod'
import { ASPECTOS, ASTROS, PUNTOS } from '../../src/core/catalogo'
import { MS_MAX, MS_MIN } from '../../src/core/motor'
import type { Vista } from '../../src/core/vista'

const lon = z.number().min(0).max(360)
const posicion = z.object({ lon, vel: z.number().min(-1000).max(1000) })
const orbe = z.number().min(0).max(30)
const astro = z.enum(ASTROS)
const punto = z.enum(PUNTOS)
const aspecto = z.enum(ASPECTOS)
const zonaValida = (zona: string) => {
  try {
    new Intl.DateTimeFormat('es', { timeZone: zona })
    return true
  } catch {
    return false
  }
}

export const esquemaVista: z.ZodType<Vista> = z.object({
  ms: z.number().min(MS_MIN).max(MS_MAX),
  zona: z.string().max(64).refine(zonaValida),
  natal: z.record(punto, posicion),
  cuspides: z.array(lon).length(12),
  modos: z.object({ nodo: z.enum(['verdadero', 'medio']), lilith: z.enum(['verdadera', 'media']), partes: z.enum(['fija', 'secta']) }),
  orbes: z.object({
    aspectos: z.record(aspecto, z.object({ activo: z.boolean(), natalLuz: orbe, natalDemas: orbe, topeTransito: orbe.nullable() })),
    orbeTransito: z.object({ personales: orbe, lentos: orbe, puntos: orbe }),
  }),
  capas: z.object({ tn: z.boolean(), tt: z.boolean(), nn: z.boolean() }),
  visibles: z.object({ natal: z.array(punto).max(PUNTOS.length), transito: z.array(astro).max(ASTROS.length) }),
  filtro: z.object({ astros: z.array(astro).max(ASTROS.length), aspectos: z.array(aspecto).max(ASPECTOS.length), puntos: z.array(punto).max(PUNTOS.length) }),
  partes: z.object({ fortuna: posicion.optional(), infortunio: posicion.optional() }) as z.ZodType<Vista['partes']>,
  foco: z.string().max(80).regex(/^[a-zA-Z:]+$/).nullable(),
})

export const esquemaPeticion = z.object({
  sesion: z.uuid().nullable(),
  mensaje: z.string().trim().min(1).max(4000),
  vista: esquemaVista,
})
