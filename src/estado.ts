import { ASPECTOS_INICIALES, type AjustesAspectos, type Modos, MODOS_INICIALES } from './core/ajustes'
import type { Capa } from './core/aspectos'
import { ASPECTOS, type AspectoId, type Astro, ASTROS_BUSCABLES, type Punto, PUNTOS } from './core/catalogo'
import { exportarPerfiles, leerPerfiles, type Perfil } from './core/perfil'

/** Lo que acompaña a la rueda; cada parte se muestra u oculta por separado. */
export type Panel = 'posiciones' | 'aspectos' | 'linea' | 'chat'

export interface Ajustes {
  paneles: Record<Panel, boolean>
  tema: 'oscuro' | 'claro'
  modos: Modos
  orbes: AjustesAspectos
  capas: Record<Capa, boolean>
  natal: Punto[]
  transito: Astro[]
  /** Filtros de la línea de tiempo y de los saltos a aspectos exactos. */
  filtro: { astros: Astro[]; aspectos: AspectoId[]; puntos: Punto[] }
  orden: 'fecha' | 'astro'
}

export const AJUSTES_INICIALES: Ajustes = {
  paneles: { posiciones: true, aspectos: true, linea: true, chat: false },
  tema: 'claro',
  modos: MODOS_INICIALES,
  orbes: ASPECTOS_INICIALES,
  capas: { tn: true, tt: false, nn: false },
  natal: [...PUNTOS],
  transito: [...ASTROS_BUSCABLES],
  filtro: { astros: ['jupiter', 'saturno', 'urano', 'neptuno', 'pluton'], aspectos: [...ASPECTOS], puntos: [...PUNTOS] },
  orden: 'fecha',
}

const PERFILES = 'carta-astral:perfiles'
const ULTIMO = 'carta-astral:ultimo'
const AJUSTES = 'carta-astral:ajustes:2'
/** Versión anterior, con tema oscuro por defecto: se conserva todo menos el tema. */
const AJUSTES_1 = 'carta-astral:ajustes:1'

export function cargarPerfiles(): { perfiles: Perfil[]; ultimo: string | null } {
  const crudo = localStorage.getItem(PERFILES)
  if (!crudo) return { perfiles: [], ultimo: null }
  try {
    return { perfiles: leerPerfiles(crudo), ultimo: localStorage.getItem(ULTIMO) }
  } catch {
    // No se descarta lo ilegible: queda una copia antes de empezar de nuevo.
    localStorage.setItem(`${PERFILES}:respaldo`, crudo)
    return { perfiles: [], ultimo: null }
  }
}

export function guardarPerfiles(perfiles: Perfil[], ultimo: string | null) {
  localStorage.setItem(PERFILES, exportarPerfiles(perfiles))
  if (ultimo) localStorage.setItem(ULTIMO, ultimo)
  else localStorage.removeItem(ULTIMO)
}

export function cargarAjustes(): Ajustes {
  try {
    const leer = (clave: string) => JSON.parse(localStorage.getItem(clave) ?? 'null') as Partial<Ajustes> | null
    return { ...AJUSTES_INICIALES, ...(leer(AJUSTES) ?? { ...leer(AJUSTES_1), tema: 'claro' }) }
  } catch {
    return AJUSTES_INICIALES
  }
}
export const guardarAjustes = (a: Ajustes) => localStorage.setItem(AJUSTES, JSON.stringify(a))

/** Quita o pone un elemento conservando el orden del catálogo. */
export function alternar<T>(lista: readonly T[], x: T, catalogo: readonly T[]): T[] {
  return catalogo.filter((y) => (y === x ? !lista.includes(x) : lista.includes(y)))
}

export type Escala = 'dia' | 'mes' | 'anio' | 'decada'
const DIA = 86_400_000
/** Mitad del recorrido del slider, en milisegundos. */
export const MITAD: Record<Escala, number> = { dia: DIA / 2, mes: 15 * DIA, anio: 183 * DIA, decada: 1826 * DIA }

/** Lo resaltado: un astro («t:sol», «n:ac») o un aspecto («a:» + su clave). */
export type Foco = string | null
export const focoAspecto = (clave: string): string => `a:${clave}`
