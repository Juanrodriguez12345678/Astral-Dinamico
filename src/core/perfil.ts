import { DateTime, IANAZone } from 'luxon'
import { limitarMs, MS_MAX, MS_MIN } from './motor'

export interface LugarNombrado {
  nombre: string
  lat: number
  lon: number
  zona: string
}
export type TipoHora = 'local' | 'ut' | 'lmt'

export interface Perfil {
  id: string
  nombre: string
  /** AAAA-MM-DD, calendario gregoriano. */
  fecha: string
  /** HH:MM:SS */
  hora: string
  tipoHora: TipoHora
  /** Minutos al este de UTC, cuando el usuario corrige el de la zona. */
  desfaseManual: number | null
  lugar: LugarNombrado
  /** AAAA-MM-DDTHH:MM en la zona del lugar del tránsito; `null` es «ahora». */
  inicioTransito: string | null
  /** `null`: el de nacimiento. */
  lugarTransito: LugarNombrado | null
}

export interface HoraResuelta {
  ms: number
  desfase: number
  aviso: 'ambigua' | 'inexistente' | null
  /** Desfases posibles cuando la hora es ambigua o inexistente. */
  opciones: number[]
}

export const lugarDeTransito = (p: Perfil) => p.lugarTransito ?? p.lugar

function relojAMs(fecha: string, hora: string): number | null {
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha)
  const h = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(hora)
  if (!f || !h) return null
  const d = DateTime.fromObject(
    { year: +f[1]!, month: +f[2]!, day: +f[3]!, hour: +h[1]!, minute: +h[2]!, second: +(h[3] ?? 0) }, { zone: 'utc' },
  )
  return d.isValid && +h[1]! < 24 ? d.toMillis() : null
}

/** Convierte la hora de nacimiento a UTC. Devuelve `null` si los datos no son válidos. */
export function resolverHora(p: Pick<Perfil, 'fecha' | 'hora' | 'tipoHora' | 'desfaseManual' | 'lugar'>): HoraResuelta | null {
  const reloj = relojAMs(p.fecha, p.hora)
  if (reloj === null) return null
  const con = (desfase: number, aviso: HoraResuelta['aviso'] = null, opciones: number[] = []): HoraResuelta | null => {
    const ms = Math.round(reloj - desfase * 60_000)
    return ms < MS_MIN || ms > MS_MAX ? null : { ms, desfase, aviso, opciones }
  }
  if (p.tipoHora === 'ut') return con(0)
  if (p.tipoHora === 'lmt') return con(p.lugar.lon * 4)
  const zona = IANAZone.create(p.lugar.zona)
  if (!zona.isValid) return p.desfaseManual === null ? null : con(p.desfaseManual)
  // Desfases vigentes antes y después: si hay un cambio cerca, la hora puede existir dos veces o ninguna.
  const dia = 86_400_000
  const antes = zona.offset(reloj - 1.5 * dia)
  const despues = zona.offset(reloj + 1.5 * dia)
  const posibles = [...new Set([antes, zona.offset(reloj - antes * 60_000), despues])]
  const validos = posibles.filter((o) => Math.abs(zona.offset(reloj - o * 60_000) - o) < 1e-6)
  const aviso = validos.length > 1 ? 'ambigua' : validos.length === 0 ? 'inexistente' : null
  return con(p.desfaseManual ?? validos[0] ?? antes, aviso, aviso ? (validos.length ? validos : [antes, despues]) : [])
}

export function msInicial(p: Perfil, ahora: number): number {
  if (!p.inicioTransito) return ahora
  const d = DateTime.fromISO(p.inicioTransito, { zone: lugarDeTransito(p).zona })
  return d.isValid ? limitarMs(d.toMillis()) : ahora
}

const texto = (x: unknown): x is string => typeof x === 'string'
const numero = (x: unknown, max: number): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= max

function leerLugar(x: unknown): LugarNombrado | null {
  if (typeof x !== 'object' || x === null) return null
  const l = x as Record<string, unknown>
  if (!texto(l.nombre) || !numero(l.lat, 90) || !numero(l.lon, 180) || !texto(l.zona) || !IANAZone.isValidZone(l.zona)) return null
  return { nombre: l.nombre, lat: l.lat, lon: l.lon, zona: l.zona }
}

function leerPerfil(x: unknown): Perfil | null {
  if (typeof x !== 'object' || x === null) return null
  const p = x as Record<string, unknown>
  const lugar = leerLugar(p.lugar)
  const lugarTransito = p.lugarTransito == null ? null : leerLugar(p.lugarTransito)
  if (!lugar || (p.lugarTransito != null && !lugarTransito)) return null
  if (!texto(p.id) || !p.id || !texto(p.nombre) || !texto(p.fecha) || !texto(p.hora)) return null
  if (p.tipoHora !== 'local' && p.tipoHora !== 'ut' && p.tipoHora !== 'lmt') return null
  if (p.desfaseManual !== null && !numero(p.desfaseManual, 16 * 60)) return null
  if (p.inicioTransito !== null && !(texto(p.inicioTransito) && DateTime.fromISO(p.inicioTransito).isValid)) return null
  const perfil: Perfil = {
    id: p.id, nombre: p.nombre, fecha: p.fecha, hora: p.hora, tipoHora: p.tipoHora,
    desfaseManual: p.desfaseManual, lugar, inicioTransito: p.inicioTransito, lugarTransito,
  }
  return resolverHora(perfil) ? perfil : null
}

export const exportarPerfiles = (perfiles: Perfil[]) =>
  JSON.stringify({ formato: 'carta-astral', version: 1, perfiles }, null, 2)

/** Lee un archivo exportado. Lanza un error legible si no sirve. */
export function leerPerfiles(json: string): Perfil[] {
  let datos: unknown
  try {
    datos = JSON.parse(json)
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  const d = datos as { formato?: unknown; perfiles?: unknown } | null
  if (d?.formato !== 'carta-astral' || !Array.isArray(d.perfiles)) throw new Error('El archivo no contiene perfiles de esta app.')
  return d.perfiles.map((x, i) => {
    const p = leerPerfil(x)
    if (!p) throw new Error(`El perfil ${i + 1} tiene datos que no son válidos. No se importó nada.`)
    return p
  })
}

/** Suma perfiles importados sin pisar los existentes: si el id coincide pero el contenido no, entra como copia. */
export function combinarPerfiles(actuales: Perfil[], nuevos: Perfil[], crearId: () => string): Perfil[] {
  const res = [...actuales]
  for (const n of nuevos) {
    const igual = res.find((p) => p.id === n.id)
    if (!igual) res.push(n)
    else if (JSON.stringify(igual) !== JSON.stringify(n)) res.push({ ...n, id: crearId() })
  }
  return res
}
