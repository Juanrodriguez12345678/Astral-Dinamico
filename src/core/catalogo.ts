export const ASTROS = [
  'sol', 'luna', 'mercurio', 'venus', 'marte', 'jupiter', 'saturno', 'urano', 'neptuno', 'pluton',
  'nodoN', 'nodoS', 'lilith', 'fortuna', 'infortunio',
] as const
export const EJES = ['ac', 'dc', 'mc', 'ic'] as const
export const PUNTOS = [...ASTROS, ...EJES] as const
/** Astros con efeméride propia en el rango; las Partes dependen del horizonte y no se buscan. */
export const ASTROS_BUSCABLES = ASTROS.filter((a) => a !== 'fortuna' && a !== 'infortunio')

export type Astro = (typeof ASTROS)[number]
export type Eje = (typeof EJES)[number]
export type Punto = (typeof PUNTOS)[number]

export const NOMBRE: Record<Punto, string> = {
  sol: 'Sol', luna: 'Luna', mercurio: 'Mercurio', venus: 'Venus', marte: 'Marte', jupiter: 'Júpiter',
  saturno: 'Saturno', urano: 'Urano', neptuno: 'Neptuno', pluton: 'Plutón', nodoN: 'Nodo Norte',
  nodoS: 'Nodo Sur', lilith: 'Lilith', fortuna: 'Fortuna', infortunio: 'Infortunio',
  ac: 'AC', dc: 'DC', mc: 'MC', ic: 'IC',
}

export const SIGNOS = [
  'Aries', 'Tauro', 'Géminis', 'Cáncer', 'Leo', 'Virgo',
  'Libra', 'Escorpio', 'Sagitario', 'Capricornio', 'Acuario', 'Piscis',
] as const

export const ASPECTOS = [
  'conjuncion', 'semisextil', 'semicuadratura', 'sextil', 'cuadratura', 'trigono', 'quincuncio', 'oposicion',
] as const
export type AspectoId = (typeof ASPECTOS)[number]

export const ANGULO: Record<AspectoId, number> = {
  conjuncion: 0, semisextil: 30, semicuadratura: 45, sextil: 60,
  cuadratura: 90, trigono: 120, quincuncio: 150, oposicion: 180,
}
export const NOMBRE_ASPECTO: Record<AspectoId, string> = {
  conjuncion: 'conjunción', semisextil: 'semisextil', semicuadratura: 'semicuadratura', sextil: 'sextil',
  cuadratura: 'cuadratura', trigono: 'trígono', quincuncio: 'quincuncio', oposicion: 'oposición',
}

/** Extremo principal y secundario de cada eje. */
const EXTREMO: Partial<Record<Punto, { eje: string; principal: boolean; otro: Punto }>> = {
  nodoN: { eje: 'nodos', principal: true, otro: 'nodoS' },
  nodoS: { eje: 'nodos', principal: false, otro: 'nodoN' },
  ac: { eje: 'horizonte', principal: true, otro: 'dc' },
  dc: { eje: 'horizonte', principal: false, otro: 'ac' },
  mc: { eje: 'meridiano', principal: true, otro: 'ic' },
  ic: { eje: 'meridiano', principal: false, otro: 'mc' },
}
export const extremo = (p: Punto) => EXTREMO[p]
