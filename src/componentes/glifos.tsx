import type { AspectoId, Punto } from '../core/catalogo'

/** Trazos propios en una caja de 24 × 24. */
const circulo = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

const PUNTO: Partial<Record<Punto, string>> = {
  sol: `${circulo(12, 12, 8)}M12 12h.01`,
  luna: 'M15.5 4a8.2 8.2 0 1 0 0 16a10 10 0 0 1 0-16z',
  mercurio: `M7.5 2.500a4.500 4.500 0 0 0 9 0${circulo(12, 11.2, 4.2)}M12 15.400v6.100M9 18.500h6`,
  venus: `${circulo(12, 8, 5)}M12 13v8.500M8.500 17.300h7`,
  marte: `${circulo(10, 14, 5.8)}M14.200 9.800L20 4M14.500 4H20v5.500`,
  jupiter: 'M5.500 7.500c1-4 7.500-4.500 7.500.5c0 4-4.500 6.500-7.500 8h14M16 5v15.500',
  saturno: 'M9 3v14M5.500 6.500h8M9 11.500c2-3 7.500-2.500 7.500 1.500c0 3-3 4-3 6.500c0 1.500 1.500 2 3 1',
  urano: `M6.500 3.500v10M17.500 3.500v10M6.500 8.500h11M12 3.500v12${circulo(12, 18.3, 2.8)}`,
  neptuno: 'M5.500 4v4.500a6.500 6.500 0 0 0 13 0V4M12 3v18.500M8.500 18h7M3.800 6l1.700-2.200L7.200 6M10.300 5L12 2.800L13.700 5M16.800 6l1.700-2.200L20.200 6',
  pluton: `${circulo(12, 5.8, 3)}M5.500 6a6.500 6.500 0 0 0 13 0M12 12.500v9M8.500 17.200h7`,
  nodoN: `M8 16.500C3.500 11.500 5.500 4 12 4s8.500 7.500 4 12.500${circulo(6.8, 18, 2.4)}${circulo(17.2, 18, 2.4)}`,
  nodoS: `M8 7.500C3.500 12.500 5.500 20 12 20s8.500-7.500 4-12.500${circulo(6.8, 6, 2.4)}${circulo(17.2, 6, 2.4)}`,
  lilith: 'M14.500 2.500a6 6 0 1 0 0 11.200a7.500 7.500 0 0 1 0-11.200zM11.500 14v7.500M8.200 18h6.600',
  fortuna: `${circulo(12, 12, 8.2)}M6.200 6.200l11.600 11.600M17.800 6.200L6.200 17.800`,
  infortunio: `${circulo(12, 12, 8.2)}M4.700 9h14.600M4.700 15h14.600`,
}

const SIGNO = [
  'M12 21V10c0-4-1.500-6.500-4-6.500S4.500 5.500 5 8.500M12 10c0-4 1.500-6.500 4-6.500s3.500 2 3 5',
  `${circulo(12, 15, 5.5)}M5 3.500c1 4 3.500 6 7 6s6-2 7-6`,
  'M5 3.500c4 2.500 10 2.500 14 0M5 20.500c4-2.500 10-2.500 14 0M9 5v14M15 5v14',
  `${circulo(7.3, 9.8, 2.8)}${circulo(16.7, 14.2, 2.8)}M4.700 8.500C7 4 15 3.500 20 7M19.300 15.500C17 20 9 20.500 4 17`,
  `${circulo(7, 14.5, 3)}M9.700 13C8 9.500 6.500 3.500 12 3.500s6 5 4 9.500c-1.500 3.500-1.500 8 3.500 7`,
  'M3.500 5c1.500 0 2 1 2 2.500V18M5.500 8c0-4 4.500-4 4.500 0v10M10 8c0-4 4.500-4 4.500 0v8.500c0 2.500 1.500 4.500 4.500 4.500M14.500 10c2.500-3 6-1.500 5 2c-.8 3-4 5.500-7 7.500',
  'M4 20h16M4 15.500h5c-2-1.500-3-3.200-3-5a6 6 0 0 1 12 0c0 1.800-1 3.500-3 5h5',
  'M3 5c1.500 0 2 1 2 2.500V18M5 8c0-4 4.500-4 4.500 0v10M9.500 8c0-4 4.500-4 4.500 0v9c0 2 1.200 3 3.200 3H21M18.500 17.500L21 20l-2.500 2.500',
  'M4.500 19.500l15-15M11.500 4.500h8v8M7 11l6 6',
  'M3.500 5c2 0 3 1.500 3 4v7M6.500 9c0-5 6-5 6 0v7.500c0 3-1.500 4.500-4 4.500M12.500 16a3.300 3.300 0 1 1 3.300 3.300c-2 0-3.300-1.300-3.300-3.300',
  'M3 10l3.600-3l3.600 3l3.600-3l3.600 3L21 7M3 17l3.600-3l3.600 3l3.600-3l3.600 3l3.600-3',
  'M6 3.500c4 5 4 12 0 17M18 3.500c-4 5-4 12 0 17M4.500 12h15',
]

const ASPECTO: Record<AspectoId, string> = {
  conjuncion: `${circulo(9.5, 14.5, 5)}M13 11l6.500-6.500`,
  semisextil: 'M3.500 17h17M12 17L6.500 6.500M12 17l5.500-10.500',
  semicuadratura: 'M19.500 19h-15l13-13',
  sextil: 'M12 3.500v17M4.600 7.700l14.800 8.600M19.400 7.700L4.600 16.300',
  cuadratura: 'M5 5h14v14H5z',
  trigono: 'M12 4.500l8.500 15h-17z',
  quincuncio: 'M3.500 7h17M12 7L6.500 17.500M12 7l5.500 10.500',
  oposicion: `${circulo(6.8, 17.2, 3.6)}${circulo(17.2, 6.8, 3.6)}M9.400 14.600l5.200-5.200`,
}
const RETRO = 'M6 19V4.500h6a4 4 0 0 1 0 8H6M11 12.500l8 9M19 13.500l-8 8'

export const trazoPunto = (p: Punto) => PUNTO[p]
export const trazoSigno = (i: number) => SIGNO[i]!
export const trazoAspecto = (a: AspectoId) => ASPECTO[a]

/** Glifo dentro de la rueda, centrado en (x, y). */
export function Trazo({ d, x, y, t }: { d: string; x: number; y: number; t: number }) {
  return <path className="glifo" d={d} transform={`translate(${x - t / 2} ${y - t / 2}) scale(${t / 24})`} />
}

function Icono({ d, titulo, clase = '' }: { d: string; titulo?: string; clase?: string }) {
  return (
    <svg className={`icono ${clase}`} viewBox="0 0 24 24" role={titulo ? 'img' : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <path className="glifo" d={d} />
    </svg>
  )
}

export function GlifoPunto({ p }: { p: Punto }) {
  const d = PUNTO[p]
  return d ? <Icono d={d} clase={`p-${p}`} /> : <span className="sigla">{p.toUpperCase()}</span>
}
export const GlifoSigno = ({ i, titulo }: { i: number; titulo?: string }) => <Icono d={SIGNO[i]!} titulo={titulo} clase={`elemento-${i % 4}`} />
export const GlifoAspecto = ({ a }: { a: AspectoId }) => <Icono d={ASPECTO[a]} />
export const Retro = () => <Icono d={RETRO} titulo="retrógrado" />
