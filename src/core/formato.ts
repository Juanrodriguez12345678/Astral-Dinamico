import { norm360 } from './angulos'
import { SIGNOS } from './catalogo'

const dos = (n: number) => String(n).padStart(2, '0')

export interface Zodiacal {
  signo: number
  grado: number
  minuto: number
}

/** Grados y minutos dentro del signo. Se truncan, así el signo nunca se adelanta. */
export function zodiacal(lon: number): Zodiacal {
  const s = Math.floor(norm360(lon) * 3600 + 1e-6) % 1_296_000
  return { signo: Math.floor(s / 108_000), grado: Math.floor((s % 108_000) / 3600), minuto: Math.floor((s % 3600) / 60) }
}

export function textoGrado(lon: number, segundos = false): string {
  const z = zodiacal(lon)
  if (!segundos) return `${dos(z.grado)}°${dos(z.minuto)}′`
  // Al segundo más cercano, sin pasar al signo siguiente.
  const s = Math.min(107_999, Math.round((norm360(lon) % 30) * 3600))
  return `${dos(Math.floor(s / 3600))}°${dos(Math.floor((s % 3600) / 60))}′${dos(s % 60)}″`
}
export const textoLongitud = (lon: number, segundos = false) =>
  `${SIGNOS[zodiacal(lon).signo]} ${textoGrado(lon, segundos)}`

export function textoOrbe(orbe: number): string {
  const m = Math.floor(orbe * 60 + 1e-9)
  return `${Math.floor(m / 60)}°${dos(m % 60)}′`
}

export function textoVelocidad(vel: number): string {
  const s = Math.abs(vel) < 0.1 ? 3 : 2
  return `${vel < 0 ? '−' : '+'}${Math.abs(vel).toFixed(s).replace('.', ',')}`
}

/** Desfase en minutos (admite segundos en fracción) → «UTC−04:56:16». */
export function textoDesfase(min: number): string {
  const s = Math.round(Math.abs(min) * 60)
  const seg = s % 60
  return `${min < 0 && s > 0 ? '−' : '+'}${dos(Math.floor(s / 3600))}:${dos(Math.floor((s % 3600) / 60))}${seg ? `:${dos(seg)}` : ''}`
}

export function leerDesfase(t: string): number | null {
  const m = /^(?:UTC)?\s*([+\-−]?)(\d{1,2})(?::?(\d{2}))?(?::(\d{2}))?$/.exec(t.trim())
  if (!m) return null
  const v = Number(m[2]) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60
  if (v > 16 * 60 || Number(m[3] ?? 0) > 59 || Number(m[4] ?? 0) > 59) return null
  return m[1] === '-' || m[1] === '−' ? -v : v
}
