import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { norm180 } from '../core/angulos'
import type { Aspecto, Posiciones } from '../core/aspectos'
import { type AspectoId, type Astro, NOMBRE, type Punto, SIGNOS } from '../core/catalogo'
import { separar } from '../core/disposicion'
import type { Casas } from '../core/motor'
import { type Foco, focoAspecto } from '../estado'
import { Trazo, trazoAspecto, trazoPunto, trazoSigno } from './glifos'

/** Radios, de dentro hacia fuera, en unidades del viewBox. */
const R = {
  aspectos: 232, casas: 260, natalGlifo: 326, natalGuia: 360,
  zodiacoInt: 382, zodiacoExt: 426, transitoGuia: 446, transitoGlifo: 479, borde: 514, ejes: 531,
}
const GLIFO = 47
const HUECO_NATAL = 8.8
const HUECO_TRANSITO = 6

type Pt = [number, number]
type Polar = (lon: number, r: number) => Pt
/** AC a la izquierda y zodiaco en sentido antihorario. */
const polar = (ac: number): Polar => (lon, r) => {
  const a = ((180 + lon - ac) * Math.PI) / 180
  return [r * Math.cos(a), -r * Math.sin(a)]
}
const linea = (a: Pt, b: Pt) => `M${a[0].toFixed(2)} ${a[1].toFixed(2)}L${b[0].toFixed(2)} ${b[1].toFixed(2)}`

const EJES_CASA = ['ac', '', '', 'ic', '', '', 'dc', '', '', 'mc', '', ''] as const

const Fondo = memo(function Fondo({ casas, natal, foco, enfocar }: {
  casas: Casas
  natal: Posiciones
  foco: Foco
  enfocar: Enfocar
}) {
  const p = polar(casas.ac.lon)
  const marcas = { fina: '', media: '', larga: '' }
  for (let g = 0; g < 360; g++) {
    const largo = g % 10 === 0 ? 9 : g % 5 === 0 ? 7 : 4
    marcas[g % 10 === 0 ? 'larga' : g % 5 === 0 ? 'media' : 'fina'] +=
      linea(p(g, R.zodiacoExt), p(g, R.zodiacoExt - largo)) + linea(p(g, R.zodiacoInt), p(g, R.zodiacoInt + largo))
  }
  return (
    <g>
      <circle className="disco" r={R.borde} />
      <circle className="anillo-transito" r={(R.zodiacoExt + R.borde) / 2} strokeWidth={R.borde - R.zodiacoExt} />
      {[R.aspectos, R.casas, R.zodiacoInt, R.zodiacoExt, R.borde].map((r) => <circle key={r} className="aro" r={r} />)}
      <path className="marca" d={marcas.fina + marcas.media} />
      <path className="marca fuerte" d={marcas.larga} />
      {SIGNOS.map((s, i) => {
        const [x, y] = p(i * 30 + 15, (R.zodiacoInt + R.zodiacoExt) / 2)
        return (
          <g key={s} className={`signo elemento-${i % 4}`}>
            <path className="limite" d={linea(p(i * 30, R.zodiacoInt), p(i * 30, R.zodiacoExt))} />
            <Trazo d={trazoSigno(i)} x={x} y={y} t={30} />
          </g>
        )
      })}
      {casas.cuspides.map((c, i) => {
        const sig = casas.cuspides[(i + 1) % 12]!
        const medio = c + (norm180(sig - c) + 360) % 360 / 2
        const [x, y] = p(medio, (R.aspectos + R.casas) / 2)
        const eje = EJES_CASA[i]
        return (
          <g key={i}>
            <path className={eje ? 'cuspide eje' : 'cuspide'} d={linea(p(c, R.aspectos), p(c, R.zodiacoInt)) + linea(p(c, R.zodiacoExt), p(c, R.borde))} />
            <text className="num-casa" x={x} y={y}>{i + 1}</text>
          </g>
        )
      })}
      {(['ac', 'dc', 'mc', 'ic'] as const).map((e) => {
        const pos = natal[e]
        if (!pos) return null
        const [x, y] = p(pos.lon, R.ejes)
        const id = `n:${e}`
        return (
          <g key={e} className={`etiqueta-eje ${foco === id ? 'fijado' : ''}`} {...enfocar(id)}>
            <text x={x} y={y}>{NOMBRE[e]}</text>
          </g>
        )
      })}
    </g>
  )
})

type Enfocar = (id: string) => {
  onPointerEnter: () => void
  onPointerLeave: () => void
  onClick: (e: React.MouseEvent) => void
}

const Etiqueta = memo(function Etiqueta({ id, punto, lon, desplazo, p, exterior, apagado, activo, enfocar }: {
  id: string
  punto: Punto
  lon: number
  desplazo: number
  p: Polar
  exterior: boolean
  apagado: boolean
  activo: boolean
  enfocar: Enfocar
}) {
  const r = exterior
    ? { borde: R.zodiacoExt, guia: R.transitoGuia, glifo: R.transitoGlifo }
    : { borde: R.zodiacoInt, guia: R.natalGuia, glifo: R.natalGlifo }
  const l = lon + desplazo
  const g = p(l, r.glifo)
  return (
    <g
      className={`astro p-${punto}${apagado ? ' apagado' : ''}${activo ? ' activo' : ''}`}
      data-astro={id} data-lon={lon} data-etiqueta={l} {...enfocar(id)}
    >
      <circle className="diana" cx={g[0]} cy={g[1]} r={GLIFO / 2 + 3} />
      <path className="guia" d={linea(p(lon, r.borde + (exterior ? -6 : 6)), p(lon, r.borde + (exterior ? 5 : -5))) + linea(p(lon, r.borde + (exterior ? 5 : -5)), p(l, r.guia))} />
      <Trazo d={trazoPunto(punto)!} x={g[0]} y={g[1]} t={GLIFO} />
    </g>
  )
})

/** Dónde va el símbolo en la línea: fijo por tipo, para que no se amontonen ni salten. */
const FRACCION: Record<AspectoId, number> = {
  conjuncion: 0, semisextil: 0.5, semicuadratura: 0.42, sextil: 0.36, cuadratura: 0.3, trigono: 0.24, quincuncio: 0.2, oposicion: 0.15,
}

const LineaAspecto = memo(function LineaAspecto({ a, la, lb, p, apagado, activo, enfocar }: {
  a: Aspecto
  la: number
  lb: number
  p: Polar
  apagado: boolean
  activo: boolean
  enfocar: Enfocar
}) {
  const cerca = 1 - a.orbe / a.orbeMax
  const A = p(la, R.aspectos)
  const B = p(lb, R.aspectos)
  const f = FRACCION[a.tipo]
  const d = linea(A, B)
  const s: Pt = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]
  return (
    <g
      className={`aspecto asp-${a.tipo} capa-${a.capa} ${a.estado ?? 'fijo'}${apagado ? ' apagado' : ''}${activo ? ' activo' : ''}`}
      style={{ '--cerca': cerca.toFixed(3) } as React.CSSProperties} data-aspecto={a.clave} {...enfocar(focoAspecto(a.clave))}
    >
      <path className="diana" d={d} />
      <path className="cuerda" d={d} />
      <circle className="fondo-simbolo" cx={s[0]} cy={s[1]} r={9.5} />
      <Trazo d={trazoAspecto(a.tipo)} x={s[0]} y={s[1]} t={14} />
    </g>
  )
})

/**
 * Lleva los desplazamientos hacia su destino en unos cuadros. Cuando un astro adelanta a otro, las
 * etiquetas cambian de orden y se cruzan deslizándose en lugar de saltar.
 */
function useSuave(destino: Record<string, number>): Record<string, number> {
  const [actual, setActual] = useState(destino)
  const meta = useRef(destino)
  const cuadro = useRef(0)
  useEffect(() => {
    meta.current = destino
    if (cuadro.current) return
    let previo = performance.now()
    let valor = actual
    const avanzar = (t: number) => {
      const k = 1 - Math.exp(-Math.min(50, Math.max(0, t - previo)) / 70)
      previo = t
      let quieto = true
      const sig: Record<string, number> = {}
      for (const [id, fin] of Object.entries(meta.current)) {
        const v = valor[id] ?? fin
        const cerca = Math.abs(fin - v) < 0.02
        sig[id] = cerca ? fin : v + (fin - v) * k
        if (sig[id] !== valor[id]) quieto = false
      }
      valor = sig
      cuadro.current = quieto ? 0 : requestAnimationFrame(avanzar)
      if (!quieto) setActual(sig)
    }
    cuadro.current = requestAnimationFrame(avanzar)
  }, [destino, actual])
  useEffect(() => () => {
    cancelAnimationFrame(cuadro.current)
    cuadro.current = 0
  }, [])
  return actual
}

const extremosDe = (a: Aspecto) => [`${a.capa === 'nn' ? 'n' : 't'}:${a.a}`, `${a.capa === 'tt' ? 't' : 'n'}:${a.b}`] as const

function Etiquetas({ pos, p, exterior, foco, conectados, enfocar, desplazos }: {
  pos: Posiciones
  p: Polar
  exterior: boolean
  foco: Foco
  conectados: Set<string> | null
  enfocar: Enfocar
  desplazos: Record<string, number>
}) {
  return Object.entries(pos).map(([k, x]) => {
    if (!trazoPunto(k as Punto)) return null
    const id = `${exterior ? 't' : 'n'}:${k}`
    return (
      <Etiqueta
        key={k} id={id} punto={k as Punto} lon={x.lon}
        desplazo={desplazos[k] ?? 0} p={p} exterior={exterior}
        apagado={conectados !== null && !conectados.has(id)} activo={foco === id} enfocar={enfocar}
      />
    )
  })
}
const EtiquetasNatales = memo(Etiquetas)

function EtiquetasTransito(props: Omit<Parameters<typeof Etiquetas>[0], 'desplazos' | 'exterior'>) {
  const destino = useMemo(
    () => separar(Object.entries(props.pos).map(([id, x]) => ({ id, lon: x.lon })), HUECO_TRANSITO), [props.pos],
  )
  return <Etiquetas {...props} exterior desplazos={useSuave(destino)} />
}

export function Rueda({ casas, natal, transito, aspectos, foco, alEntrar, alFijar }: {
  casas: Casas
  natal: Posiciones
  transito: Posiciones<Astro>
  aspectos: Aspecto[]
  foco: Foco
  alEntrar: (f: Foco) => void
  alFijar: (f: Foco) => void
}) {
  const p = useMemo(() => polar(casas.ac.lon), [casas])
  const enfocar = useMemo<Enfocar>(() => (id) => ({
    onPointerEnter: () => alEntrar(id),
    onPointerLeave: () => alEntrar(null),
    onClick: (e) => {
      e.stopPropagation()
      alFijar(id)
    },
  }), [alEntrar, alFijar])

  const conectados = useMemo(() => {
    if (!foco) return null
    const s = new Set<string>([foco])
    for (const a of aspectos) {
      const [x, y] = extremosDe(a)
      if (focoAspecto(a.clave) === foco || x === foco || y === foco) s.add(x).add(y)
    }
    return s
  }, [foco, aspectos])

  const desplazosNatales = useMemo(
    () => separar(Object.entries(natal).filter(([k]) => trazoPunto(k as Punto)).map(([id, x]) => ({ id, lon: x.lon })), HUECO_NATAL), [natal],
  )
  // Las más cercanas a la exactitud quedan encima.
  // La conjunción no lleva línea: se ve en que los astros están juntos, y se resalta en ellos.
  const orden = useMemo(() => aspectos.filter((a) => a.tipo !== 'conjuncion').sort((a, b) => b.orbe / b.orbeMax - a.orbe / a.orbeMax), [aspectos])

  return (
    <svg className="rueda" viewBox="-552 -552 1104 1104" role="img" aria-label="Rueda con la carta natal y los tránsitos" onClick={() => alFijar(null)}>
      <Fondo casas={casas} natal={natal} foco={foco} enfocar={enfocar} />
      <g className="aspectos">
        {orden.map((a) => {
          const la = (a.capa === 'nn' ? natal[a.a] : transito[a.a as Astro])!.lon
          const lb = (a.capa === 'tt' ? transito[a.b as Astro] : natal[a.b])!.lon
          const [x, y] = extremosDe(a)
          const propio = foco === focoAspecto(a.clave)
          return (
            <LineaAspecto
              key={a.clave} a={a} la={la} lb={lb} p={p} enfocar={enfocar} activo={propio}
              apagado={foco !== null && !propio && x !== foco && y !== foco}
            />
          )
        })}
      </g>
      <EtiquetasNatales pos={natal} p={p} exterior={false} foco={foco} conectados={conectados} enfocar={enfocar} desplazos={desplazosNatales} />
      <EtiquetasTransito pos={transito} p={p} foco={foco} conectados={conectados} enfocar={enfocar} />
    </svg>
  )
}
